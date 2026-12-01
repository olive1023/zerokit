import { useEffect, useMemo, useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CreditCard, Download, Save } from 'lucide-react';
import { useApp } from '../../state';
import { ballisticOf, primarySight, trajectory, zeroCrossings, type TrajRow } from '../../core/profileCalc';
import { formatDistance, formatOffset, formatVelocity, inToMm, inToM, inToYd, mToIn, ydToIn } from '../../core/units';
import { offsetToUnits } from '../../core/angles';
import { Button, Card, Empty, Field, NumberInput, QuickButtons, Segmented, download } from '../../ui/kit';
import { layoutsToPdf } from '../../pdf/renderPdf';
import { cardLayout, cardSheetLayout, type DopeCard } from '../../pdf/dopeCard';

const SERIES_COLORS = ['#f59e0b', '#ff4d4f', '#60a5fa', '#a78bfa', '#34d399', '#f472b6'];

export function holdText(bulletVsSightIn: number, fmt: (v: number) => string) {
  if (Math.abs(bulletVsSightIn) < 0.1) return 'dead on';
  return `hold ${fmt(Math.abs(bulletVsSightIn))} ${bulletVsSightIn < 0 ? 'HIGH' : 'LOW'}`;
}

export function TrajectoryTab() {
  const { active, ammo, units, saveProfile } = useApp();
  const [ammoId, setAmmoId] = useState(active?.ammoId ?? '');
  const [zeroIn, setZero] = useState(active?.setup.zeroDistanceIn ?? 360);
  const [rangeYd, setRangeYd] = useState<'25' | '50' | '100'>('50');
  const [refId, setRefId] = useState<string | undefined>();
  const [showBore, setShowBore] = useState(false);
  // Reset only when the user switches profile, not on every data refresh.
  useEffect(() => { if (active) { setAmmoId(active.ammoId); setZero(active.setup.zeroDistanceIn); setRefId(primarySight(active)?.id); } }, [active?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const a = ammo.find((x) => x.id === ammoId);
  const b = ballisticOf(a);
  const sights = active?.sights ?? [];
  const ref = sights.find((s) => s.id === refId) ?? (active ? primarySight(active) : undefined);
  const metric = units === 'metric';
  const maxIn = metric ? mToIn(Number(rangeYd)) : ydToIn(Number(rangeYd));
  const stepIn = metric ? mToIn(0.5) : 12;
  const dists = useMemo(() => { const out: number[] = []; for (let x = 0; x <= maxIn + 1e-6; x += stepIn) out.push(x); return out; }, [maxIn, stepIn]);
  const rows = useMemo<TrajRow[]>(() => (active ? trajectory(sights, b, zeroIn, dists, ref?.id) : []), [active, sights, b.muzzleVelocityFps, b.bcG1, b.gravity, zeroIn, dists, ref?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Near and far zero from a fine sweep well past the chart, so they show even outside the chart range.
  const allCrossings = useMemo(() => {
    if (!active) return [];
    const far = Math.max(zeroIn * 4, ydToIn(300)), st = ydToIn(0.25), xs: number[] = [];
    for (let x = st; x <= far; x += st) xs.push(x);
    return zeroCrossings(trajectory(sights, b, zeroIn, xs, ref?.id));
  }, [active, sights, b.muzzleVelocityFps, b.bcG1, b.gravity, zeroIn, ref?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Ignore crossings right next to the zero (a zero near the apex just grazes the line).
  const gap = Math.max(18, zeroIn * 0.05);
  const nearZero = allCrossings.filter((c) => c < zeroIn - gap).at(0);
  const farZero = allCrossings.filter((c) => c > zeroIn + gap).at(0);
  // Fixed rows plus the zero distance and the far zero (if within 100 yd/m), sorted.
  const tableD = useMemo(() => {
    const base = [3, 5, 7, 10, 15, 25, 50, 75, 100].map(metric ? mToIn : ydToIn);
    const extra = [zeroIn, ...(farZero && farZero <= (metric ? mToIn(100) : ydToIn(100)) ? [farZero] : [])];
    return [...base.filter((d) => extra.every((e) => Math.abs(d - e) > 6)), ...extra].sort((x, y) => x - y);
  }, [metric, zeroIn, farZero]);
  const table = useMemo(() => (active ? trajectory(sights, b, zeroIn, tableD, ref?.id) : []), [active, sights, b.muzzleVelocityFps, b.bcG1, b.gravity, zeroIn, ref?.id, tableD]); // eslint-disable-line react-hooks/exhaustive-deps
  // Zero distance is entered in yards (imperial) or metres, like a range card.
  const zConv = { unit: metric ? 'm' : 'yd', to: (v: number) => (metric ? inToM(v) : inToYd(v)), from: (v: number) => (metric ? mToIn(v) : ydToIn(v)) };
  const zPresets = [7, 10, 15, 25, 50, 100].map((n) => ({ v: metric ? mToIn(n) : ydToIn(n), label: `${n} ${zConv.unit}` }));
  const zeroChanged = active ? Math.abs(zeroIn - active.setup.zeroDistanceIn) > 0.5 : false;
  if (!active) return <Empty>Create a profile first.</Empty>;

  const yConv = (v: number) => (metric ? inToMm(v) / 10 : v);
  const yUnit = metric ? 'cm' : 'in';
  const xConv = (xIn: number) => (metric ? +(xIn / mToIn(1)).toFixed(2) : +(xIn / 36).toFixed(2));
  const data = rows.map((r) => {
    const o: Record<string, number> = { x: xConv(r.xIn), bullet: +yConv(r.bulletVsRef).toFixed(3) };
    sights.forEach((s) => (o[s.id] = +yConv(r.lineVsRef[s.id] ?? 0).toFixed(3)));
    if (showBore) o.bore = +yConv(r.boreVsRef).toFixed(3);
    return o;
  });
  const crossings = zeroCrossings(rows.filter((r) => r.xIn > 0));
  const fmt = (v: number) => formatOffset(v, units);
  const distLabel = (xIn: number) => formatDistance(xIn, units, true).replace(/\.0 /, ' ');

  // Wallet card holds 7 rows: always the zero (and far zero), then the most used distances.
  const u = metric ? mToIn : ydToIn;
  const isSpecial = (x: number) => Math.abs(x - zeroIn) < 0.5 || (farZero != null && Math.abs(x - farZero) < 0.5);
  const pref = [10, 25, 50, 5, 15, 3, 7, 75, 100].map(u);
  const cardRows = [...table.filter((r) => isSpecial(r.xIn)), ...pref.map((d) => table.find((r) => !isSpecial(r.xIn) && Math.abs(r.xIn - d) < 0.5)).filter((r): r is TrajRow => !!r)]
    .slice(0, 7).sort((x, y) => x.xIn - y.xIn);
  const card: DopeCard = {
    title: active.name,
    sub: `${a?.name ?? ''} · ${a?.gravity ? formatVelocity(a.muzzleVelocityFps, units) : 'no drop'} · zero ${formatDistance(zeroIn, units)}`,
    sightNames: sights.map((s) => s.name),
    rows: cardRows.map((r) => ({ dist: distLabel(r.xIn), holds: sights.map((s) => holdText(r.vs[s.id]!.y, fmt).replace('hold ', '')) })),
    date: new Date().toISOString().slice(0, 10),
  };
  const safe = active.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase();

  const TooltipBox = ({ active: on, label }: { active?: boolean; label?: number }) => {
    if (!on || label == null) return null;
    const r = rows.find((q) => Math.abs(xConv(q.xIn) - label) < 1e-6);
    if (!r) return null;
    return (
      <div className="bg-ink-900 border border-ink-600 rounded-lg p-2 text-xs num">
        <div className="font-semibold mb-1">{metric ? `${label} m` : `${label} yd (${(r.xIn / 12).toFixed(0)} ft)`}</div>
        {sights.map((s) => { const v = r.vs[s.id]!.y; return <div key={s.id}>vs {s.name}: {v >= 0 ? '+' : '−'}{fmt(Math.abs(v))} ({r.xIn > 0 ? offsetToUnits(v, r.xIn, 'MOA').toFixed(1) : '0'} MOA)</div>; })}
        <div className="text-ink-400 mt-1">{formatVelocity(r.vFps, units)} · {(r.tS * 1000).toFixed(0)} ms</div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <Card title="Trajectory inputs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Field label="Ammo"><select value={ammoId} onChange={(e) => setAmmoId(e.target.value)}>{ammo.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
          <Field label="Zero distance" hint={zeroChanged ? `Profile zero is ${distLabel(active.setup.zeroDistanceIn)}` : 'Distance where the sight and bullet meet'}><NumberInput value={zeroIn} min={0.01} digits={1} unit={zConv.unit} toDisplay={zConv.to} fromDisplay={zConv.from} onChange={(v) => v && setZero(v)} /></Field>
          <Field label="Chart range"><Segmented value={rangeYd} onChange={setRangeYd} options={[{ value: '25', label: metric ? '25 m' : '25 yd' }, { value: '50', label: metric ? '50 m' : '50 yd' }, { value: '100', label: metric ? '100 m' : '100 yd' }]} /></Field>
          <Field label="Reference line"><select value={ref?.id ?? ''} onChange={(e) => setRefId(e.target.value)}>{sights.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        </div>
        <div className="mt-3 flex flex-wrap gap-3 items-center">
          <QuickButtons label="Zero presets" values={zPresets} onPick={setZero} />
          {zeroChanged && <Button small icon={<Save size={14} />} onClick={() => saveProfile({ ...active, setup: { ...active.setup, zeroDistanceIn: zeroIn } })}>Save {distLabel(zeroIn)} as profile zero</Button>}
          <label className="flex items-center gap-2 text-sm text-ink-300"><input type="checkbox" checked={showBore} onChange={(e) => setShowBore(e.target.checked)} /> Show bore axis</label>
        </div>
      </Card>
      <Card title={`Path relative to ${ref?.name ?? 'bore'} (${yUnit})`}>
        <div className="h-[320px] sm:h-[380px] -ml-2">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 18, right: 20, bottom: 24, left: 0 }}>
              <CartesianGrid stroke="#222a33" />
              <XAxis dataKey="x" type="number" domain={[0, Number(rangeYd)]} stroke="#8696a8" tick={{ fontSize: 12 }} label={{ value: metric ? 'Distance (m)' : 'Distance (yd)', position: 'insideBottom', offset: -14, fill: '#8696a8', fontSize: 12 }} />
              <YAxis stroke="#8696a8" tick={{ fontSize: 12 }} width={44} label={{ value: yUnit, angle: -90, position: 'insideLeft', fill: '#8696a8', fontSize: 12 }} />
              <Tooltip content={<TooltipBox />} />
              <Legend verticalAlign="top" height={30} wrapperStyle={{ fontSize: 12 }} />
              <ReferenceLine x={xConv(zeroIn)} stroke="#8696a8" strokeDasharray="4 4" label={{ value: 'zero', fill: '#aab6c4', fontSize: 11, position: 'top' }} />
              {crossings.filter((c) => Math.abs(c - zeroIn) > stepIn).map((c) => <ReferenceLine key={c} x={xConv(c)} stroke="#3ecf8e" strokeDasharray="2 4" label={{ value: c < zeroIn ? 'near zero' : 'far zero', fill: '#3ecf8e', fontSize: 11, position: 'top' }} />)}
              <Line type="monotone" dataKey="bullet" name="Bullet" stroke="#e6ebf0" strokeWidth={2.5} dot={false} isAnimationActive={false} />
              {sights.map((s, i) => <Line key={s.id} type="linear" dataKey={s.id} name={`${s.name} line`} stroke={SERIES_COLORS[i % SERIES_COLORS.length]} strokeWidth={1.75} strokeDasharray={s.kind === 'laser' ? '6 3' : undefined} dot={false} isAnimationActive={false} />)}
              {showBore && <Line type="linear" dataKey="bore" name="Bore axis" stroke="#8696a8" strokeDasharray="2 2" dot={false} isAnimationActive={false} />}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card title="Holdover table" actions={<>
        <Button small icon={<CreditCard size={14} />} onClick={() => download(`dope-card-${safe}.pdf`, layoutsToPdf([cardLayout(card)], [3.5, 2], 'landscape').output('blob'))}>Wallet card 3.5 × 2 in</Button>
        <Button small icon={<Download size={14} />} onClick={() => download(`dope-cards-sheet-${safe}.pdf`, layoutsToPdf([cardSheetLayout(card)], 'letter').output('blob'))}>Sheet of 8</Button>
      </>}>
        <p className="text-sm mb-2">Zeroed at <b>{distLabel(zeroIn)}</b> with {ref?.name ?? 'the sight'}
          {nearZero != null && <> · near zero <b>{distLabel(nearZero)}</b></>}
          {farZero != null ? <> · far zero <b>{distLabel(farZero)}</b></> : <> · bullet stays below the sight past the zero</>}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm num min-w-[520px]">
            <thead className="text-xs text-ink-400 text-left"><tr><th className="py-1">Distance</th>{sights.map((s) => <th key={s.id}>Impact vs {s.name}</th>)}<th>Velocity</th><th>Time</th></tr></thead>
            <tbody>
              {table.map((r) => (
                <tr key={r.xIn} className={`border-t border-ink-700 align-top ${Math.abs(r.xIn - zeroIn) < 0.5 ? 'bg-amber-500/10' : ''}`}>
                  <td className="py-2 font-semibold">{distLabel(r.xIn)}{Math.abs(r.xIn - zeroIn) < 0.5 && <div className="text-xs text-amber-400">ZERO</div>}{farZero != null && Math.abs(r.xIn - farZero) < 0.5 && <div className="text-xs text-ok">far zero</div>}</td>
                  {sights.map((s) => { const v = r.vs[s.id]!.y; return (
                    <td key={s.id}><div>{v >= 0 ? '+' : '−'}{fmt(Math.abs(v))} · {Math.abs(offsetToUnits(v, r.xIn, 'MOA')).toFixed(1)} MOA</div><div className={Math.abs(v) < 0.1 ? 'text-ok text-xs' : 'text-amber-400 text-xs'}>{holdText(v, fmt)}</div></td>
                  ); })}
                  <td>{formatVelocity(r.vFps, units)}</td><td>{(r.tS * 1000).toFixed(0)} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-ink-400 mt-2">Up close the bullet strikes below a sight mounted above the bore (mechanical offset), so you hold high. Wallet card shows the first two sights.</p>
      </Card>
    </div>
  );
}
