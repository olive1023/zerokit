import { useRef, useState } from 'react';
import { Copy, Download, Pencil, Plus, Star, Trash2, Upload } from 'lucide-react';
import { useApp } from '../../state';
import { store } from '../../data/store';
import type { AmmoLoad, Profile, Sight } from '../../data/types';
import { SCHEMA_VERSION, nowIso, uid } from '../../data/types';
import { distanceField, formatDistance, formatOffset, formatVelocity, offsetField, velocityField } from '../../core/units';
import { Banner, Button, Card, Field, Modal, NumberInput, download } from '../../ui/kit';
import { SightEditor } from './SightEditor';
import { exportUserData, importBackup, migrateToBackup } from '../../data/backup';
import type { Backup } from '../../data/schema';

const newSight = (kind: 'optic' | 'laser', primary: boolean): Sight => ({
  id: uid(), kind, name: kind === 'optic' ? 'Optic' : 'Laser', offsetUpIn: kind === 'optic' ? 1 : -1, offsetRightIn: 0,
  isPrimary: kind === 'optic' ? primary : undefined, laserMode: kind === 'laser' ? 'convergent' : undefined,
  elevation: { kind: 'clicks', unit: 'MOA', clickValue: 1, cwMoves: 'up' }, windage: { kind: 'clicks', unit: 'MOA', clickValue: 1, cwMoves: 'right' },
  power: { type: 'none' },
});

export function ProfileEditor({ initial, onClose }: { initial: Profile; onClose: () => void }) {
  const { units, ammo, saveProfile } = useApp();
  const [p, setP] = useState<Profile>(initial);
  const [err, setErr] = useState<string | null>(null);
  const set = (patch: Partial<Profile>) => setP((o) => ({ ...o, ...patch }));
  const setSights = (sights: Sight[]) => set({ sights });
  const dist = { unit: distanceField.unit(units), toDisplay: (v: number) => distanceField.toDisplay(v, units), fromDisplay: (v: number) => distanceField.fromDisplay(v, units) };
  const save = async () => {
    if (!p.name.trim()) return setErr('Give the profile a name');
    if (p.sights.some((s) => !s.name.trim())) return setErr('Every sight needs a name');
    const optics = p.sights.filter((s) => s.kind === 'optic');
    let sights = p.sights;
    if (optics.length && !optics.some((o) => o.isPrimary)) sights = sights.map((s) => (s.id === optics[0]!.id ? { ...s, isPrimary: true } : s));
    await saveProfile({ ...p, sights });
    onClose();
  };
  return (
    <Modal title={initial.name ? `Edit ${initial.name}` : 'New profile'} onClose={onClose} wide>
      <div className="flex flex-col gap-4">
        <Field label="Profile name"><input value={p.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Carry pistol" /></Field>
        <Card title="Firearm">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <Field label="Make"><input value={p.firearm.make} onChange={(e) => set({ firearm: { ...p.firearm, make: e.target.value } })} /></Field>
            <Field label="Model"><input value={p.firearm.model} onChange={(e) => set({ firearm: { ...p.firearm, model: e.target.value } })} /></Field>
            <Field label="Caliber"><input value={p.firearm.caliber} onChange={(e) => set({ firearm: { ...p.firearm, caliber: e.target.value } })} /></Field>
            <Field label="Barrel length"><NumberInput value={p.firearm.barrelLengthIn} min={0} unit={offsetField.unit(units)} toDisplay={(v) => offsetField.toDisplay(v, units)} fromDisplay={(v) => offsetField.fromDisplay(v, units)} onChange={(v) => set({ firearm: { ...p.firearm, barrelLengthIn: v ?? 0 } })} /></Field>
          </div>
        </Card>
        <Card title={`Sights (${p.sights.length})`} actions={<>
          <Button small icon={<Plus size={16} />} onClick={() => setSights([...p.sights, newSight('optic', !p.sights.some((s) => s.kind === 'optic'))])}>Optic</Button>
          <Button small icon={<Plus size={16} />} onClick={() => setSights([...p.sights, newSight('laser', false)])}>Laser</Button>
        </>}>
          <div className="flex flex-col gap-3">
            {p.sights.length === 0 && <p className="text-sm text-ink-400">No sights. Add an optic and/or a laser. A profile with none still works for bore-sight reference.</p>}
            {p.sights.map((s, i) => (
              <SightEditor key={s.id} sight={s} units={units} canUp={i > 0} canDown={i < p.sights.length - 1}
                onChange={(ns) => setSights(p.sights.map((x) => (x.id === s.id ? ns : x)))}
                onRemove={() => setSights(p.sights.filter((x) => x.id !== s.id))}
                onMove={(d) => { const a = [...p.sights]; const j = i + d; [a[i], a[j]] = [a[j]!, a[i]!]; setSights(a); }}
                onMakePrimary={() => setSights(p.sights.map((x) => (x.kind === 'optic' ? { ...x, isPrimary: x.id === s.id } : x)))} />
            ))}
          </div>
        </Card>
        <Card title="Ammo & setup">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Ammo"><select value={p.ammoId} onChange={(e) => set({ ammoId: e.target.value })}>{ammo.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
            <Field label="Ammo lot"><input value={p.ammoLot ?? ''} onChange={(e) => set({ ammoLot: e.target.value })} /></Field>
            <Field label="Bore-sight target distance"><NumberInput value={p.setup.boreSightDistanceIn} min={0.01} {...dist} onChange={(v) => v && set({ setup: { ...p.setup, boreSightDistanceIn: v } })} /></Field>
            <Field label="Zero distance"><NumberInput value={p.setup.zeroDistanceIn} min={0.01} {...dist} onChange={(v) => v && set({ setup: { ...p.setup, zeroDistanceIn: v } })} /></Field>
            <Field label="Bore sighter adapter"><input value={p.setup.boreSighterAdapter ?? ''} onChange={(e) => set({ setup: { ...p.setup, boreSighterAdapter: e.target.value } })} /></Field>
            <Field label="Mount screw torque" hint="Use the optic/mount maker's spec"><NumberInput allowNull value={p.setup.mountTorqueInLb ?? null} min={0} unit="in-lb" onChange={(v) => set({ setup: { ...p.setup, mountTorqueInLb: v ?? undefined } })} /></Field>
            <Field label="Torque check every"><NumberInput value={p.setup.torqueCheckEveryRounds ?? 500} min={1} digits={0} unit="rounds" onChange={(v) => v && set({ setup: { ...p.setup, torqueCheckEveryRounds: Math.round(v) } })} /></Field>
            <Field label="Round count"><NumberInput value={p.roundCount} min={0} digits={0} onChange={(v) => set({ roundCount: Math.round(v ?? 0) })} /></Field>
          </div>
        </Card>
        {err && <Banner tone="danger">{err}</Banner>}
        <div className="flex justify-end gap-2 sticky bottom-0 bg-ink-850 py-2"><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save}>Save profile</Button></div>
      </div>
    </Modal>
  );
}

export const newAmmo = (userId: string): AmmoLoad => ({ id: uid(), userId, name: '', caliber: '', bulletDiameterIn: 0.355, bulletWeightGr: 124, muzzleVelocityFps: 1150, bcG1: 0.15, gravity: true, builtIn: false });

export function AmmoEditor({ initial, onClose, onSaved }: { initial: AmmoLoad; onClose: () => void; onSaved?: (a: AmmoLoad) => void }) {
  const { units, refresh } = useApp();
  const [a, setA] = useState(initial);
  const save = async () => { const saved = { ...a, name: a.name.trim(), builtIn: false }; await store.saveAmmo(saved); await refresh(); onSaved?.(saved); onClose(); };
  return (
    <Modal title={initial.name ? `Edit ${initial.name}` : 'New ammo load'} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2"><Field label="Name"><input value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} /></Field></div>
        <Field label="Caliber"><input value={a.caliber} onChange={(e) => setA({ ...a, caliber: e.target.value })} /></Field>
        <Field label="Bullet diameter"><NumberInput value={a.bulletDiameterIn} min={0.01} unit={offsetField.unit(units)} toDisplay={(v) => offsetField.toDisplay(v, units)} fromDisplay={(v) => offsetField.fromDisplay(v, units)} onChange={(v) => v && setA({ ...a, bulletDiameterIn: v })} /></Field>
        <Field label="Bullet weight"><NumberInput value={a.bulletWeightGr} min={0} unit="gr" onChange={(v) => setA({ ...a, bulletWeightGr: v ?? 0 })} /></Field>
        <Field label="Muzzle velocity" hint="From your barrel; chronograph if you can"><NumberInput value={a.muzzleVelocityFps} min={1} digits={0} unit={velocityField.unit(units)} toDisplay={(v) => velocityField.toDisplay(v, units)} fromDisplay={(v) => velocityField.fromDisplay(v, units)} onChange={(v) => v && setA({ ...a, muzzleVelocityFps: v })} /></Field>
        <Field label="G1 BC" hint="Blank = ignore drag"><NumberInput allowNull value={a.bcG1} min={0.001} max={2} onChange={(v) => setA({ ...a, bcG1: v })} /></Field>
        <Field label="Gravity"><label className="flex items-center gap-2 min-h-[44px]"><input type="checkbox" checked={a.gravity} onChange={(e) => setA({ ...a, gravity: e.target.checked })} /> {a.gravity ? 'Include drop' : 'Pure geometry'}</label></Field>
        <div className="col-span-2"><Field label="Notes"><input value={a.notes ?? ''} onChange={(e) => setA({ ...a, notes: e.target.value })} /></Field></div>
      </div>
      <div className="flex justify-end gap-2 mt-4"><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save} disabled={!a.name.trim()}>Save</Button></div>
    </Modal>
  );
}

function BackupCard() {
  const { user, refresh, setPrefs } = useApp();
  const [photos, setPhotos] = useState(true);
  const [pending, setPending] = useState<Backup | null>(null);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'danger'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const doExport = async () => {
    const b = await exportUserData(user.id, photos);
    download(`zerokit-${user.username}-${new Date().toISOString().slice(0, 10)}.json`, new Blob([JSON.stringify(b, null, 1)], { type: 'application/json' }));
    setPrefs({ lastExportAt: new Date().toISOString().slice(0, 10) });
  };
  const onFile = async (f: File) => {
    try { setPending(migrateToBackup(JSON.parse(await f.text()), user.id)); setMsg(null); }
    catch (e) { setMsg({ tone: 'danger', text: e instanceof Error ? e.message : 'Could not read file' }); }
  };
  const doImport = async (mode: 'merge' | 'replace') => {
    if (!pending) return;
    const r = await importBackup(pending, user.id, mode);
    setPending(null); await refresh();
    setMsg({ tone: 'ok', text: `Imported ${r.profiles} profiles, ${r.ammo} ammo loads, ${r.log} log entries.` });
  };
  return (
    <Card title="Backup (your data only)">
      <div className="flex flex-wrap gap-2 items-center">
        <Button icon={<Download size={16} />} onClick={doExport}>Export JSON</Button>
        <label className="flex items-center gap-2 text-sm text-ink-300"><input type="checkbox" checked={photos} onChange={(e) => setPhotos(e.target.checked)} /> include target photos</label>
        <Button icon={<Upload size={16} />} onClick={() => fileRef.current?.click()}>Import JSON</Button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
      </div>
      {msg && <div className="mt-3 whitespace-pre-line"><Banner tone={msg.tone}>{msg.text}</Banner></div>}
      {pending && (
        <Modal title="Import backup" onClose={() => setPending(null)}>
          <p className="text-sm mb-4">{pending.profiles.length} profiles, {pending.ammo.length} ammo loads, {pending.zeroLog.length + pending.maintenance.length} log entries, {pending.photos.length} photos.</p>
          <div className="flex flex-col gap-2">
            <Button variant="primary" onClick={() => doImport('merge')}>Merge (add alongside my data)</Button>
            <Button variant="danger" onClick={() => doImport('replace')}>Replace all my data</Button>
          </div>
        </Modal>
      )}
    </Card>
  );
}

export function ProfilesTab() {
  const { user, profiles, ammo, active, setActive, units, refresh, ammoById } = useApp();
  const [editing, setEditing] = useState<Profile | null>(null);
  const [editingAmmo, setEditingAmmo] = useState<AmmoLoad | null>(null);
  const [confirmDel, setConfirmDel] = useState<Profile | null>(null);
  const blank = (): Profile => ({
    id: uid(), userId: user.id, name: '', schemaVersion: SCHEMA_VERSION, createdAt: nowIso(), updatedAt: nowIso(),
    firearm: { make: '', model: '', caliber: '', barrelLengthIn: 0 }, sights: [newSight('optic', true)], ammoId: ammo[0]?.id ?? '',
    setup: { boreSightDistanceIn: 36, zeroDistanceIn: 360, torqueCheckEveryRounds: 500 }, roundCount: 0,
  });
  return (
    <div className="flex flex-col gap-4">
      <Card title="Firearm profiles" actions={<Button variant="primary" small icon={<Plus size={16} />} onClick={() => setEditing(blank())}>New profile</Button>}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {profiles.map((p) => (
            <div key={p.id} className={`min-w-0 rounded-lg border p-3 flex flex-col gap-2 ${active?.id === p.id ? 'border-amber-500 bg-amber-500/5' : 'border-ink-700 bg-ink-900'}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold truncate">{p.name}</div>
                  <div className="text-xs text-ink-400">{[p.firearm.make, p.firearm.model, p.firearm.caliber].filter(Boolean).join(' · ') || 'No firearm details'}</div>
                </div>
                {active?.id === p.id ? <span className="text-xs text-amber-400 flex items-center gap-1"><Star size={14} /> Active</span> : <Button small onClick={() => setActive(p.id)}>Use</Button>}
              </div>
              <ul className="text-xs text-ink-300 flex flex-col gap-0.5">
                {p.sights.map((s) => (
                  <li key={s.id} className="num">{s.kind === 'optic' ? '◉' : '✦'} {s.name}: {formatOffset(Math.abs(s.offsetUpIn), units)} {s.offsetUpIn < 0 ? 'below' : 'above'}{s.offsetRightIn ? `, ${formatOffset(Math.abs(s.offsetRightIn), units)} ${s.offsetRightIn < 0 ? 'left' : 'right'}` : ''}{s.isPrimary ? ' (primary)' : ''}</li>
                ))}
                <li>Ammo: {ammoById(p.ammoId)?.name ?? '—'} · Zero {formatDistance(p.setup.zeroDistanceIn, units)} · Bore-sight {formatDistance(p.setup.boreSightDistanceIn, units)}</li>
              </ul>
              <div className="flex flex-wrap gap-2 mt-1">
                <Button small icon={<Pencil size={14} />} onClick={() => setEditing(p)}>Edit</Button>
                <Button small icon={<Copy size={14} />} onClick={async () => { await store.duplicateProfile(p); await refresh(); }}>Duplicate</Button>
                <Button small variant="danger" icon={<Trash2 size={14} />} onClick={() => setConfirmDel(p)}>Delete</Button>
              </div>
            </div>
          ))}
        </div>
        {profiles.length === 0 && <p className="text-sm text-ink-400">No profiles yet. Create one for each gun.</p>}
      </Card>
      <Card title="Ammo library" actions={<Button small icon={<Plus size={16} />} onClick={() => setEditingAmmo(newAmmo(user.id))}>New load</Button>}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm num">
            <thead className="text-ink-400 text-xs text-left"><tr><th className="py-1">Name</th><th>Weight</th><th>Velocity</th><th>G1 BC</th><th /></tr></thead>
            <tbody>
              {ammo.map((a) => (
                <tr key={a.id} className="border-t border-ink-700">
                  <td className="py-2 pr-2">{a.name}{a.builtIn && <span className="text-ink-400 text-xs"> · preset</span>}</td>
                  <td>{a.bulletWeightGr ? `${a.bulletWeightGr} gr` : '—'}</td>
                  <td>{a.gravity ? formatVelocity(a.muzzleVelocityFps, units) : '—'}</td>
                  <td>{a.gravity ? a.bcG1 ?? 'no drag' : 'no drop'}</td>
                  <td className="text-right whitespace-nowrap">
                    <Button small variant="ghost" aria-label={`Edit ${a.name}`} onClick={() => setEditingAmmo(a)} icon={<Pencil size={14} />} />
                    <Button small variant="ghost" aria-label={`Duplicate ${a.name}`} onClick={async () => { await store.saveAmmo({ ...a, id: uid(), name: `${a.name} (copy)`, builtIn: false }); await refresh(); }} icon={<Copy size={14} />} />
                    <Button small variant="ghost" aria-label={`Delete ${a.name}`} disabled={profiles.some((p) => p.ammoId === a.id)} title="In use by a profile" onClick={async () => { await store.deleteAmmo(user.id, a.id); await refresh(); }} icon={<Trash2 size={14} />} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <BackupCard />
      {editing && <ProfileEditor initial={editing} onClose={() => setEditing(null)} />}
      {editingAmmo && <AmmoEditor initial={editingAmmo} onClose={() => setEditingAmmo(null)} />}
      {confirmDel && (
        <Modal title="Delete profile?" onClose={() => setConfirmDel(null)}>
          <p className="text-sm mb-4">Delete <b>{confirmDel.name}</b> and its zero log and maintenance history? This cannot be undone.</p>
          <div className="flex justify-end gap-2"><Button onClick={() => setConfirmDel(null)}>Cancel</Button>
            <Button variant="danger" onClick={async () => { await store.deleteProfile(user.id, confirmDel.id); setConfirmDel(null); await refresh(); }}>Delete</Button></div>
        </Modal>
      )}
    </div>
  );
}
