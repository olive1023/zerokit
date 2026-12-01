import { Fragment, useEffect, useState } from 'react';
import { BellOff, Download, Image as ImageIcon, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../state';
import { store } from '../../data/store';
import type { MaintenanceEvent, MaintenanceKind, ZeroLogEntry } from '../../data/types';
import { uid } from '../../data/types';
import { profileReminders, addDays, dueStatus, type Reminder } from '../../core/reminders';
import { formatDistance, formatOffset } from '../../core/units';
import { Banner, Button, Card, Empty, Field, Modal, NumberInput, download } from '../../ui/kit';

const today = () => new Date().toISOString().slice(0, 10);

export function useReminders(): Reminder[] {
  const { active, user, prefs } = useApp();
  const [events, setEvents] = useState<MaintenanceEvent[]>([]);
  useEffect(() => { if (active) store.maintenance(user.id, active.id).then(setEvents); }, [active, user.id]);
  if (!active) return [];
  const r = profileReminders(active, events, today());
  const lastExport = prefs.lastExportAt;
  if (!lastExport || dueStatus(addDays(lastExport, 30), today(), 0).level !== 'ok')
    r.push({ key: 'backup', level: 'warn', title: 'Back up your data', detail: lastExport ? `Last export ${lastExport}` : 'No backup exported yet (Profiles tab)' });
  const sn = prefs.snoozed ?? {};
  return r.filter((x) => !(sn[x.key] && sn[x.key]! > Date.now()));
}

function PhotoThumb({ id }: { id: string }) {
  const { user } = useApp();
  const [url, setUrl] = useState<string | null>(null);
  const [big, setBig] = useState(false);
  useEffect(() => { let u: string | null = null; store.photo(user.id, id).then((p) => { if (p) { u = URL.createObjectURL(p.blob); setUrl(u); } }); return () => { if (u) URL.revokeObjectURL(u); }; }, [id, user.id]);
  if (!url) return <div className="w-16 h-20 bg-ink-800 rounded flex items-center justify-center"><ImageIcon size={16} className="text-ink-400" /></div>;
  return <>
    <button onClick={() => setBig(true)} aria-label="View photo"><img src={url} alt="Target" className="w-16 h-20 object-cover rounded border border-ink-700" /></button>
    {big && <Modal title="Target photo" onClose={() => setBig(false)} wide><img src={url} alt="Target" className="w-full" /></Modal>}
  </>;
}

export function LogTab() {
  const { active, user, units, saveProfile, setPrefs, prefs, ammoById } = useApp();
  const [zeros, setZeros] = useState<ZeroLogEntry[]>([]);
  const [events, setEvents] = useState<MaintenanceEvent[]>([]);
  const [adding, setAdding] = useState<{ kind: MaintenanceKind; date: string; notes: string; sightId?: string } | null>(null);
  const [custom, setCustom] = useState<number | null>(25);
  const reminders = useReminders();
  const [pendingDel, setPendingDel] = useState<string | null>(null);
  const load = async () => { if (!active) return; setZeros(await store.zeroLog(user.id, active.id)); setEvents(await store.maintenance(user.id, active.id)); };
  useEffect(() => { load(); }, [active?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!active) return <Empty>Create a profile first.</Empty>;
  const fmt = (v: number) => formatOffset(v, units);

  const addRounds = async (n: number) => {
    const total = active.roundCount + n;
    await store.addMaintenance({ id: uid(), userId: user.id, profileId: active.id, date: today(), kind: 'rounds', value: n, notes: `+${n} (total ${total})` });
    await saveProfile({ ...active, roundCount: total });
    load();
  };
  const addEvent = async () => {
    if (!adding) return;
    const e: MaintenanceEvent = { id: uid(), userId: user.id, profileId: active.id, date: adding.date, kind: adding.kind, sightId: adding.sightId, notes: adding.notes || undefined, value: adding.kind === 'torque' ? active.roundCount : undefined };
    await store.addMaintenance(e);
    if (adding.kind === 'battery' && adding.sightId) {
      await saveProfile({ ...active, sights: active.sights.map((s) => (s.id !== adding.sightId ? s : s.power.type === 'replaceable' ? { ...s, power: { ...s.power, installedAt: adding.date } } : s.power.type === 'rechargeable' ? { ...s, power: { ...s.power, lastChargedAt: adding.date } } : s)) });
    }
    setAdding(null); load();
  };
  const exportCsv = () => {
    const rows = [['type', 'date', 'detail', 'sight', 'distance', 'ammo', 'lot', 'mpi_x_in', 'mpi_y_in', 'es_in', 'correction', 'notes']];
    zeros.forEach((z) => rows.push(['zero', z.date, `${z.shots.length} shots`, z.sightName, formatDistance(z.distanceIn, units), z.ammoName, z.ammoLot ?? '', z.mpi.x.toFixed(3), z.mpi.y.toFixed(3), z.extremeSpreadIn.toFixed(3), z.correctionText.join(' | '), z.notes ?? '']));
    events.forEach((e) => rows.push([e.kind, e.date, String(e.value ?? ''), active.sights.find((s) => s.id === e.sightId)?.name ?? '', '', '', '', '', '', '', '', e.notes ?? '']));
    download(`zerokit-log-${active.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`, new Blob([rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }));
  };
  const lastTorque = events.find((e) => e.kind === 'torque');
  const timeline: { date: string; z?: ZeroLogEntry; e?: MaintenanceEvent }[] = [...zeros.map((z) => ({ date: z.date, z })), ...events.map((e) => ({ date: e.date, e }))].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,380px)_1fr] gap-4">
      <div className="flex flex-col gap-4">
        {reminders.length > 0 && (
          <Card title="Reminders">
            <div className="flex flex-col gap-2">
              {reminders.map((r) => (
                <Banner key={r.key} tone={r.level === 'overdue' ? 'danger' : 'warn'} action={<Button small variant="ghost" aria-label="Snooze 7 days" icon={<BellOff size={14} />} onClick={() => setPrefs({ snoozed: { ...(prefs.snoozed ?? {}), [r.key]: Date.now() + 7 * 86_400_000 } })} />}>
                  <b>{r.title}</b><div className="text-xs opacity-90">{r.detail}</div>
                </Banner>
              ))}
            </div>
          </Card>
        )}
        <Card title="Summary">
          <dl className="text-sm grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 num">
            <dt className="text-ink-400">Last zero</dt><dd>{active.lastZero ? `${active.lastZero.date} · ${formatDistance(active.lastZero.distanceIn, units)} · ${active.sights.find((s) => s.id === active.lastZero!.sightId)?.name ?? ''}` : 'none yet'}</dd>
            <dt className="text-ink-400">Ammo</dt><dd>{ammoById(active.ammoId)?.name ?? '—'}{active.ammoLot ? ` · lot ${active.ammoLot}` : ''}</dd>
            {active.sights.map((s) => (
              <Fragment key={s.id}><dt className="text-ink-400">{s.name}</dt>
                <dd>{s.power.type === 'replaceable' ? `${s.power.model} installed ${s.power.installedAt}, due ${addDays(s.power.installedAt, s.power.replaceEveryDays)}` : s.power.type === 'rechargeable' ? `charged ${s.power.lastChargedAt}, due ${addDays(s.power.lastChargedAt, s.power.chargeEveryDays)}` : 'no power source'}</dd></Fragment>
            ))}
            <dt className="text-ink-400">Torque</dt><dd>{active.setup.mountTorqueInLb ? `${active.setup.mountTorqueInLb} in-lb` : 'spec not set'}{lastTorque ? ` · checked ${lastTorque.date}` : ' · never checked'}</dd>
            <dt className="text-ink-400">Rounds</dt><dd className="text-lg font-semibold">{active.roundCount.toLocaleString()}</dd>
          </dl>
          <div className="flex flex-wrap gap-2 mt-3 items-end">
            <Button small onClick={() => addRounds(50)}>+50</Button>
            <Button small onClick={() => addRounds(100)}>+100</Button>
            <div className="w-28"><NumberInput value={custom} min={1} digits={0} onChange={setCustom} ariaLabel="Custom round count" /></div>
            <Button small onClick={() => custom && addRounds(Math.round(custom))}>Add</Button>
          </div>
        </Card>
        <Card title="Log an event">
          <div className="flex flex-wrap gap-2">
            {(['battery', 'torque', 'clean', 'remount', 'other'] as MaintenanceKind[]).map((k) => (
              <Button key={k} small icon={<Plus size={14} />} onClick={() => setAdding({ kind: k, date: today(), notes: '', sightId: k === 'battery' || k === 'remount' ? active.sights[0]?.id : undefined })}>
                {k === 'battery' ? 'Battery / charge' : k === 'torque' ? 'Torque check' : k[0]!.toUpperCase() + k.slice(1)}
              </Button>
            ))}
          </div>
        </Card>
      </div>
      <Card title="History" actions={<Button small icon={<Download size={14} />} onClick={exportCsv}>CSV</Button>}>
        {timeline.length === 0 ? <Empty>No entries yet. Save a group from the Analyzer or log an event.</Empty> : (
          <ul className="flex flex-col divide-y divide-ink-700">
            {timeline.map((t) => t.z ? (
              <li key={t.z.id} className="py-3 flex gap-3">
                {t.z.photoId ? <PhotoThumb id={t.z.photoId} /> : <div className="w-16" />}
                <div className="flex-1 min-w-0 text-sm">
                  <div className="font-semibold">{t.z.confirmsEntryId ? 'Confirmation group' : 'Zero group'} · {t.z.sightName} · {formatDistance(t.z.distanceIn, units)}</div>
                  <div className="text-xs text-ink-400">{new Date(t.z.date).toLocaleString()} · {t.z.ammoName}{t.z.ammoLot ? ` lot ${t.z.ammoLot}` : ''} · {t.z.shots.length - t.z.excludedShotIdx.length} shots</div>
                  <div className="num text-xs mt-1">MPI {fmt(Math.abs(t.z.mpi.y))} {t.z.mpi.y < 0 ? 'low' : 'high'}, {fmt(Math.abs(t.z.mpi.x))} {t.z.mpi.x < 0 ? 'left' : 'right'} of the target frame · ES {fmt(t.z.extremeSpreadIn)}</div>
                  {t.z.correctionText.map((c) => <div key={c} className="text-xs text-amber-400">{c}</div>)}
                  <input className="mt-2 w-full text-xs" placeholder="Notes" defaultValue={t.z.notes ?? ''} onBlur={(e) => store.updateZero(t.z!.id, { notes: e.target.value })} />
                </div>
                <Button small variant={pendingDel === t.z.id ? 'danger' : 'ghost'} aria-label="Delete entry" icon={<Trash2 size={14} />} onClick={async () => { if (pendingDel === t.z!.id) { await store.deleteZero(user.id, t.z!.id); setPendingDel(null); load(); } else setPendingDel(t.z!.id); }}>{pendingDel === t.z.id ? 'Confirm' : null}</Button>
              </li>
            ) : (
              <li key={t.e!.id} className="py-2.5 flex gap-3 text-sm items-start">
                <div className="w-16 text-xs text-ink-400 uppercase pt-0.5">{t.e!.kind}</div>
                <div className="flex-1"><div>{t.e!.date}{t.e!.sightId ? ` · ${active.sights.find((s) => s.id === t.e!.sightId)?.name ?? ''}` : ''}</div>{t.e!.notes && <div className="text-xs text-ink-400">{t.e!.notes}</div>}</div>
                <Button small variant="ghost" aria-label="Delete event" icon={<Trash2 size={14} />} onClick={async () => { await store.deleteMaintenance(user.id, t.e!.id); load(); }} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      {adding && (
        <Modal title={`Log ${adding.kind}`} onClose={() => setAdding(null)}>
          <div className="flex flex-col gap-3">
            <Field label="Date"><input type="date" value={adding.date} onChange={(e) => setAdding({ ...adding, date: e.target.value })} /></Field>
            {(adding.kind === 'battery' || adding.kind === 'remount') && (
              <Field label="Sight"><select value={adding.sightId} onChange={(e) => setAdding({ ...adding, sightId: e.target.value })}>{active.sights.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            )}
            {adding.kind === 'torque' && <p className="text-sm text-ink-400">Records the check at {active.roundCount} rounds.</p>}
            <Field label="Notes"><input value={adding.notes} onChange={(e) => setAdding({ ...adding, notes: e.target.value })} /></Field>
            <div className="flex justify-end gap-2"><Button onClick={() => setAdding(null)}>Cancel</Button><Button variant="primary" onClick={addEvent}>Save</Button></div>
          </div>
        </Modal>
      )}
    </div>
  );
}
