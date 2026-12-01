import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Download, Printer, Ruler, Save } from 'lucide-react';
import { useApp, ls } from '../../state';
import type { Sight } from '../../data/types';
import { ballisticOf, marksAt } from '../../core/profileCalc';
import { distanceField, formatDistance, formatOffset, ftToIn, inToMm, offsetField, type UnitSystem } from '../../core/units';
import { offsetToUnits } from '../../core/angles';
import { buildChecklistLayout, buildTargetPages, PAGE, type PageSize } from '../../pdf/layout';
import { layoutsToPdf } from '../../pdf/renderPdf';
import { SvgLayout } from '../../pdf/SvgLayout';
import { Banner, Button, Card, Field, Modal, NumberInput, QuickButtons, Segmented, download, Empty, inArtifact } from '../../ui/kit';
import { checklistLines, type CustomItems } from '../checklist/items';
import { AmmoEditor, newAmmo } from '../profiles/Profiles';
import { getPrintScale, scaleOk, setPrintScale } from './printScale';

type Mode = 'single' | 'multi' | 'dryfire';
type ChecklistOpt = 'none' | 'page2' | 'bottom';

export const quickDist = (units: UnitSystem, feet: number[]) =>
  feet.map((f) => ({ v: ftToIn(f), label: units === 'metric' ? `${(f * 0.3048).toFixed(1)} m` : `${f} ft` }));

export function PrintVerify({ size, onClose }: { size: PageSize; onClose: () => void }) {
  const { units } = useApp();
  const [h, setH] = useState<number | null>(4);
  const [v, setV] = useState<number | null>(4);
  const sx = (h ?? 0) / 4, sy = (v ?? 0) / 4;
  const ok = scaleOk(sx, sy);
  const save = () => { setPrintScale({ pageSize: size, scaleX: sx, scaleY: sy, verifiedAt: new Date().toISOString().slice(0, 10), ok }); onClose(); };
  const f = { unit: offsetField.unit(units), toDisplay: (x: number) => offsetField.toDisplay(x, units), fromDisplay: (x: number) => offsetField.fromDisplay(x, units) };
  return (
    <Modal title={`Verify your ${PAGE[size].label} print`} onClose={onClose}>
      <div className="flex flex-col gap-3 text-sm">
        <p>Measure both 4.00 in bars on the printed sheet with a steel ruler and enter what you measured ({units === 'metric' ? '101.6 mm' : '4.00 in'} is perfect).</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Horizontal bar"><NumberInput value={h} min={0.1} {...f} onChange={setH} /></Field>
          <Field label="Vertical bar"><NumberInput value={v} min={0.1} {...f} onChange={setV} /></Field>
        </div>
        <p className="num text-ink-300">Scale: {(sx * 100).toFixed(1)}% × {(sy * 100).toFixed(1)}%</p>
        {ok ? <Banner tone="ok">Within 1%. Your printer prints true scale.</Banner> : (
          <Banner tone="danger">More than 1% off. In the print dialog choose <b>Actual size</b> or <b>100%</b>, turn off <b>Fit to page / Shrink oversized pages</b>, and print again. The analyzer will still correct for the measured scale.</Banner>
        )}
        <div className="flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save measurement</Button></div>
      </div>
    </Modal>
  );
}

export function TargetsTab() {
  const { active, activeAmmo, ammo, units, saveProfile, user } = useApp();
  const [distanceIn, setDistance] = useState(active?.setup.boreSightDistanceIn ?? 36);
  const [zeroIn, setZero] = useState(active?.setup.zeroDistanceIn ?? 360);
  const [ammoId, setAmmoId] = useState(active?.ammoId ?? '');
  const [addingAmmo, setAddingAmmo] = useState(false);
  const [sights, setSights] = useState<Sight[]>(active?.sights ?? []);
  const [include, setInclude] = useState<string[]>(active?.sights.map((s) => s.id) ?? []);
  const [size, setSize] = useState<PageSize>(() => ls.get<PageSize>('zk:pageSize', 'letter'));
  const [mode, setMode] = useState<Mode>('single');
  const [multi, setMulti] = useState<number[]>([360, 540, 900, 1800]);
  const [checkOpt, setCheckOpt] = useState<ChecklistOpt>('none');
  const [verify, setVerify] = useState(false);
  const [, force] = useState(0);

  useEffect(() => {
    if (!active) return;
    setDistance(active.setup.boreSightDistanceIn); setZero(active.setup.zeroDistanceIn); setAmmoId(active.ammoId);
    setSights(active.sights); setInclude(active.sights.map((s) => s.id));
    // Reset only when the user switches profile, not on every data refresh (e.g. after adding ammo).
  }, [active?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => ls.set('zk:pageSize', size), [size]);

  const ammoSel = ammo.find((a) => a.id === ammoId) ?? activeAmmo;
  const b = ballisticOf(ammoSel);
  const used = sights.filter((s) => include.includes(s.id));
  const marks = useMemo(() => marksAt(used, b, distanceIn, zeroIn), [used, b.muzzleVelocityFps, b.bcG1, b.gravity, distanceIn, zeroIn]); // eslint-disable-line react-hooks/exhaustive-deps
  const fmt = (v: number) => formatOffset(v, units);
  const zFmt = (v: number) => formatDistance(v, units, units === 'imperial' && v >= 90);
  const scale = getPrintScale(size);

  const custom = ls.get<{ custom?: CustomItems }>(`zk:check:${user.id}:${active?.id}`, {}).custom ?? { added: [], hidden: [] };
  const lines = active ? checklistLines({ ...active, sights: used }, units, custom) : [];
  const layout = useMemo(() => {
    if (!active) return null;
    const header = [
      `${active.name} — ${mode === 'multi' ? '4 zero distances, one bench setup' : mode === 'dryfire' ? 'Dry-fire + bore-sight' : 'Bore-sight target'}`,
      `${used.map((s) => `${s.name} ${fmt(Math.abs(s.offsetUpIn))} ${s.offsetUpIn < 0 ? 'below' : 'above'}${s.offsetRightIn ? ` ${fmt(Math.abs(s.offsetRightIn))} ${s.offsetRightIn < 0 ? 'L' : 'R'}` : ''}${s.kind === 'laser' ? ` (${s.laserMode})` : ''}`).join(' · ') || 'Bore reference only'}`,
      `Ammo: ${ammoSel?.name ?? '—'}${ammoSel && !ammoSel.gravity ? ' — PURE GEOMETRY' : ''} ${mode !== 'multi' ? ` · Zero ${zFmt(zeroIn)}` : ' · Each box is a different zero distance'}`,
    ];
    const footerId = `ZeroKit v1 | ${PAGE[size].label} | ${active.name} | D ${formatDistance(distanceIn, units)} | Z ${formatDistance(zeroIn, units)} | ${mode} | ${new Date().toISOString().slice(0, 10)}`;
    return buildTargetPages({
      size, mode, header, footerId, marks, distanceLabel: formatDistance(distanceIn, units), fmtOffset: fmt,
      banner: `PAPER AT ${formatDistance(distanceIn, units).toUpperCase()} FROM MUZZLE`, zeroLabel: zFmt(zeroIn),
      multi: multi.map((z) => ({ label: `Paper at ${formatDistance(distanceIn, units)} · zeroes at ${zFmt(z)}`, marks: marksAt(used, b, distanceIn, z) })),
      checklistAtBottom: checkOpt === 'bottom' && mode === 'single' ? lines : undefined,
    });
  }, [active, size, mode, marks, multi, used, zeroIn, distanceIn, units, ammoSel, checkOpt, lines.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!active) return <Empty>Create a profile first.</Empty>;
  const dist = { unit: distanceField.unit(units), toDisplay: (v: number) => distanceField.toDisplay(v, units), fromDisplay: (v: number) => distanceField.fromDisplay(v, units) };

  const makePdf = () => {
    if (!layout) return null;
    const pages = [...layout];
    if (checkOpt === 'page2' || (checkOpt === 'bottom' && mode !== 'single')) pages.push(buildChecklistLayout(size, `Range & Zero Checklist — ${active.name}`, lines, 'ZeroKit v1 | checklist'));
    return layoutsToPdf(pages, size);
  };
  const fileName = `zerokit-${mode}-${active.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${size}.pdf`;
  const onDownload = () => { const d = makePdf(); if (d) download(fileName, d.output('blob')); if (!scale) setTimeout(() => setVerify(true), 400); };
  const onPrint = () => { const d = makePdf(); if (!d) return; const url = URL.createObjectURL(d.output('blob')); window.open(url, '_blank'); if (!scale) setTimeout(() => setVerify(true), 800); };
  const saveToProfile = () => saveProfile({ ...active, sights: active.sights.map((s) => sights.find((x) => x.id === s.id) ?? s), setup: { ...active.setup, boreSightDistanceIn: distanceIn, zeroDistanceIn: zeroIn }, ammoId });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,420px)_1fr] gap-4">
      <div className="flex flex-col gap-4">
        <Card title="Distances">
          <div className="flex flex-col gap-3">
            <Field label="Muzzle-to-paper distance" hint="Measure from the muzzle to the paper. Leave the gun and paper here for every box."><NumberInput value={distanceIn} min={0.01} {...dist} onChange={(v) => v && setDistance(v)} /></Field>
            <QuickButtons label="Target distance presets" values={quickDist(units, [3, 10, 15, 30, 75])} onPick={setDistance} />
            {mode !== 'multi' ? <>
              <Field label="Zero distance (where you will shoot)"><NumberInput value={zeroIn} min={0.01} {...dist} onChange={(v) => v && setZero(v)} /></Field>
              <QuickButtons label="Zero distance presets" values={quickDist(units, [30, 45, 75, 150])} onPick={setZero} />
            </> : <p className="text-sm text-ink-400">4-in-1: set the four zero distances under Printable target.</p>}
            <Field label="Ammo"><select value={ammoId} onChange={(e) => (e.target.value === '__new__' ? setAddingAmmo(true) : setAmmoId(e.target.value))}>{ammo.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}<option value="__new__">+ Add new ammo…</option></select></Field>
            {addingAmmo && <AmmoEditor initial={newAmmo(user.id)} onClose={() => setAddingAmmo(false)} onSaved={(a) => setAmmoId(a.id)} />}
          </div>
        </Card>
        <Card title="Sights on this target">
          <div className="flex flex-col gap-3">
            {sights.length === 0 && <p className="text-sm text-ink-400">This profile has no sights; the target shows the bore reference only.</p>}
            {sights.map((s) => (
              <div key={s.id} className="border border-ink-700 rounded-lg p-2 flex flex-col gap-2">
                <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={include.includes(s.id)} onChange={(e) => setInclude(e.target.checked ? [...include, s.id] : include.filter((x) => x !== s.id))} /> {s.name} <span className="text-xs text-ink-400">({s.kind})</span></label>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Up (+) / down (−)"><NumberInput value={s.offsetUpIn} unit={offsetField.unit(units)} toDisplay={(v) => offsetField.toDisplay(v, units)} fromDisplay={(v) => offsetField.fromDisplay(v, units)} onChange={(v) => setSights(sights.map((x) => (x.id === s.id ? { ...x, offsetUpIn: v ?? 0 } : x)))} /></Field>
                  <Field label="Right (+) / left (−)"><NumberInput value={s.offsetRightIn} unit={offsetField.unit(units)} toDisplay={(v) => offsetField.toDisplay(v, units)} fromDisplay={(v) => offsetField.fromDisplay(v, units)} onChange={(v) => setSights(sights.map((x) => (x.id === s.id ? { ...x, offsetRightIn: v ?? 0 } : x)))} /></Field>
                </div>
                {s.kind === 'laser' && <Segmented ariaLabel={`${s.name} alignment`} value={s.laserMode ?? 'convergent'} onChange={(m) => setSights(sights.map((x) => (x.id === s.id ? { ...x, laserMode: m } : x)))}
                  options={[{ value: 'parallel', label: 'Parallel' }, { value: 'convergent', label: 'Convergent' }]} />}
              </div>
            ))}
            <Button small icon={<Save size={14} />} onClick={saveToProfile}>Save these settings to profile</Button>
          </div>
        </Card>
        <Card title="Where each mark goes">
          <table className="w-full text-sm num">
            <thead className="text-xs text-ink-400 text-left"><tr><th>Mark</th><th>Vertical</th><th>Horizontal</th><th>Angle</th></tr></thead>
            <tbody>
              {marks.map((m) => (
                <tr key={m.sight.id} className="border-t border-ink-700">
                  <td className="py-1.5">{m.sight.name}</td>
                  <td>{fmt(Math.abs(m.pos.y))} {m.pos.y >= 0 ? 'up' : 'down'}</td>
                  <td>{Math.abs(m.pos.x) < 5e-4 ? '—' : `${fmt(Math.abs(m.pos.x))} ${m.pos.x > 0 ? 'R' : 'L'}`}</td>
                  <td>{offsetToUnits(Math.hypot(m.pos.x, m.pos.y), distanceIn, 'MOA').toFixed(1)} MOA</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-ink-400 mt-2">Measured from the bore-laser dot. {units === 'metric' ? '' : `(${inToMm(1).toFixed(1)} mm per inch)`}</p>
        </Card>
      </div>
      <div className="flex flex-col gap-4 min-w-0">
        <Card title="Printable target" actions={scale ? (scale.ok ? <span className="text-xs text-ok flex items-center gap-1"><CheckCircle2 size={14} /> Printer verified</span> : <span className="text-xs text-danger">Printer off by {((Math.max(Math.abs(scale.scaleX - 1), Math.abs(scale.scaleY - 1))) * 100).toFixed(1)}%</span>) : <span className="text-xs text-amber-400">Printer not verified</span>}>
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              <Segmented ariaLabel="Target type" value={mode} onChange={setMode} options={[{ value: 'single', label: 'Single' }, { value: 'multi', label: '4-in-1' }, { value: 'dryfire', label: 'Dry-fire' }]} />
              <Segmented ariaLabel="Page size" value={size} onChange={setSize} options={[{ value: 'letter', label: 'Letter' }, { value: 'a4', label: 'A4' }]} />
            </div>
            {mode === 'multi' && (
              <div className="grid grid-cols-4 gap-2">
                {multi.map((d, i) => <Field key={i} label={`Box ${i + 1} zero`}><NumberInput value={d} min={0.01} {...dist} onChange={(v) => v && setMulti(multi.map((x, j) => (j === i ? v : x)))} /></Field>)}
              </div>
            )}
            <Field label="Print checklist">
              <Segmented value={checkOpt} onChange={setCheckOpt} options={[{ value: 'none', label: 'No' }, { value: 'page2', label: 'Page 2 (back)' }, { value: 'bottom', label: 'Bottom of page' }]} />
            </Field>
            <Banner tone="warn">Print at <b>Actual size / 100%</b>. Turn off <b>Fit to page</b>. Then measure the 4.00 in bars.</Banner>
            {layout?.flatMap((l) => l.warnings).map((w) => <Banner key={w} tone="danger">{w}</Banner>)}
            {layout && layout.length > 1 && <Banner tone="info">These marks are too far apart for four boxes on one sheet, so the 4-in-1 prints as {layout.length} pages with two boxes each.</Banner>}
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" icon={<Download size={16} />} onClick={onDownload}>Download PDF</Button>
              {!inArtifact() && <Button icon={<Printer size={16} />} onClick={onPrint}>Open to print</Button>}
              <Button icon={<Ruler size={16} />} onClick={() => setVerify(true)}>Verify print scale</Button>
            </div>
          </div>
        </Card>
        {layout && <div className="bg-ink-800 rounded-xl p-2 sm:p-4 flex flex-col gap-4">{layout.map((l, i) => <SvgLayout key={i} layout={l} className="w-full max-w-[640px] mx-auto shadow-lg rounded" />)}</div>}
      </div>
      {verify && <PrintVerify size={size} onClose={() => { setVerify(false); force((n) => n + 1); }} />}
    </div>
  );
}
