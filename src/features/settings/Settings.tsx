import { useEffect, useState } from 'react';
import { KeyRound, Trash2, UserPlus, ShieldAlert } from 'lucide-react';
import { useApp } from '../../state';
import { adminResetPassword, createUser, deleteUserAndData } from '../../data/auth';
import { store } from '../../data/store';
import type { User } from '../../data/types';
import { Banner, Button, Card, Field, Modal, NumberInput, Segmented } from '../../ui/kit';
import { ChangePasswordForm } from '../auth/Login';

function UsersAdmin() {
  const { user } = useApp();
  const [users, setUsers] = useState<User[]>([]);
  const [adding, setAdding] = useState(false);
  const [reset, setReset] = useState<User | null>(null);
  const [del, setDel] = useState<User | null>(null);
  const [form, setForm] = useState({ username: '', displayName: '', pw: '', admin: false });
  const [typed, setTyped] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const load = async () => setUsers(await store.users());
  useEffect(() => { load(); }, []);
  return (
    <Card title="Users on this device" actions={<Button small icon={<UserPlus size={16} />} onClick={() => { setAdding(true); setErr(null); }}>Add user</Button>}>
      <ul className="flex flex-col divide-y divide-ink-700">
        {users.map((u) => (
          <li key={u.id} className="py-2 flex items-center gap-2 flex-wrap">
            <div className="flex-1 min-w-0"><div className="font-medium">{u.displayName} <span className="text-ink-400 text-xs">@{u.username}</span></div>
              <div className="text-xs text-ink-400">{u.isAdmin ? 'Admin' : 'User'}{u.mustChangePassword ? ' · must set password' : ''}</div></div>
            <Button small icon={<KeyRound size={14} />} onClick={() => { setReset(u); setErr(null); setForm({ ...form, pw: '' }); }}>Reset password</Button>
            <Button small variant="danger" disabled={u.id === user.id} icon={<Trash2 size={14} />} onClick={() => { setDel(u); setTyped(''); }}>Delete</Button>
          </li>
        ))}
      </ul>
      {adding && (
        <Modal title="Add user" onClose={() => setAdding(false)}>
          <div className="flex flex-col gap-3">
            <Field label="Username"><input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} autoCapitalize="none" /></Field>
            <Field label="Display name"><input value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} /></Field>
            <Field label="Temporary password" hint="They must change it at first sign-in"><input type="password" value={form.pw} onChange={(e) => setForm({ ...form, pw: e.target.value })} /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.admin} onChange={(e) => setForm({ ...form, admin: e.target.checked })} /> Admin (can manage users)</label>
            {err && <Banner tone="danger">{err}</Banner>}
            <div className="flex justify-end gap-2"><Button onClick={() => setAdding(false)}>Cancel</Button>
              <Button variant="primary" onClick={async () => { try { await createUser(form.username, form.displayName, form.pw, form.admin); setAdding(false); setForm({ username: '', displayName: '', pw: '', admin: false }); load(); } catch (e) { setErr((e as Error).message); } }}>Create</Button></div>
          </div>
        </Modal>
      )}
      {reset && (
        <Modal title={`Reset password for ${reset.displayName}`} onClose={() => setReset(null)}>
          <div className="flex flex-col gap-3">
            <Field label="Temporary password" hint="At least 8 characters; they must change it at next sign-in"><input type="password" value={form.pw} onChange={(e) => setForm({ ...form, pw: e.target.value })} /></Field>
            {err && <Banner tone="danger">{err}</Banner>}
            <div className="flex justify-end gap-2"><Button onClick={() => setReset(null)}>Cancel</Button>
              <Button variant="primary" onClick={async () => { try { await adminResetPassword(reset.id, form.pw); setReset(null); load(); } catch (e) { setErr((e as Error).message); } }}>Reset</Button></div>
          </div>
        </Modal>
      )}
      {del && (
        <Modal title={`Delete ${del.displayName}?`} onClose={() => setDel(null)}>
          <p className="text-sm mb-3">This deletes the account and all of its profiles, logs and photos on this device. Type <b>{del.username}</b> to confirm.</p>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} className="w-full mb-3" />
          <div className="flex justify-end gap-2"><Button onClick={() => setDel(null)}>Cancel</Button>
            <Button variant="danger" disabled={typed !== del.username} onClick={async () => { await deleteUserAndData(del.id); setDel(null); load(); }}>Delete</Button></div>
        </Modal>
      )}
    </Card>
  );
}

export function SettingsTab() {
  const { user, prefs, setPrefs } = useApp();
  const [pw, setPw] = useState(false);
  const [done, setDone] = useState(false);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => { navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null)); }, []);
  return (
    <div className="flex flex-col gap-4 max-w-3xl">
      <Card title="Display">
        <div className="flex flex-col gap-3">
          <Field label="Units"><Segmented value={prefs.units} onChange={(u) => setPrefs({ units: u })} options={[{ value: 'imperial', label: 'Imperial (ft / in)' }, { value: 'metric', label: 'Metric (m / cm)' }]} /></Field>
          <Field label="Auto-lock after inactivity"><NumberInput value={prefs.idleMinutes} min={5} max={240} digits={0} unit="min" onChange={(v) => v && setPrefs({ idleMinutes: Math.round(v) })} /></Field>
        </div>
      </Card>
      <Card title={`Account: ${user.displayName}`}>
        {done && <div className="mb-3"><Banner tone="ok">Password changed.</Banner></div>}
        {pw ? <ChangePasswordForm user={user} onDone={() => { setPw(false); setDone(true); }} onCancel={() => setPw(false)} /> : <Button icon={<KeyRound size={16} />} onClick={() => setPw(true)}>Change my password</Button>}
      </Card>
      {user.isAdmin && <UsersAdmin />}
      <Card title="About the login and your data">
        <div className="text-sm text-ink-300 flex flex-col gap-2">
          <p>ZeroKit has no server. Accounts and data live only in this browser on this device. The login keeps users' data separate and keeps casual people out; it is not strong security, and data is not encrypted on the device.</p>
          <p>Passwords are stored as salted PBKDF2-SHA-256 hashes, never as text.</p>
          <p>Browsers can clear site data. Export a backup from the Profiles tab regularly{prefs.lastExportAt ? ` (last export ${prefs.lastExportAt})` : ' (no export yet)'}.{persisted === false ? ' This browser has not granted persistent storage.' : persisted ? ' Persistent storage is granted.' : ''}</p>
        </div>
      </Card>
      <Card title="Safety">
        <div className="text-sm text-ink-300 flex gap-2"><ShieldAlert className="text-amber-400 shrink-0" size={18} />
          <p>ZeroKit helps align sights. It never replaces live-fire confirmation. Follow range rules, keep the gun pointed in a safe direction, verify the chamber is empty when bore-sighting, and remove the bore sighter before loading.</p></div>
      </Card>
    </div>
  );
}
