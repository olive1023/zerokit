import { useState } from 'react';
import { Crosshair, Eye, EyeOff, LogIn } from 'lucide-react';
import { login, changePassword } from '../../data/auth';
import type { User } from '../../data/types';
import { Banner, Button, Field } from '../../ui/kit';

export function LoginScreen({ onLogin }: { onLogin: (u: User, stay: boolean) => void }) {
  const [username, setUsername] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [stay, setStay] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    const r = await login(username, pw);
    setBusy(false);
    if (r.ok) onLogin(r.user, stay); else setErr(r.error);
  };
  return (
    <div className="min-h-full flex items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm bg-ink-850 border border-ink-700 rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center"><Crosshair /></div>
          <div><h1 className="text-xl font-bold tracking-wide">ZeroKit</h1><p className="text-xs text-ink-400">Bore-sight · Laser · Ballistics · Zero</p></div>
        </div>
        <Field label="Username"><input autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} required /></Field>
        <Field label="Password">
          <div className="flex">
            <input className="flex-1 rounded-r-none" autoComplete="current-password" type={show ? 'text' : 'password'} value={pw} onChange={(e) => setPw(e.target.value)} required />
            <button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)} className="px-3 bg-ink-800 border border-l-0 border-ink-700 rounded-r-md">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
          </div>
        </Field>
        <label className="flex items-center gap-2 text-sm text-ink-300"><input type="checkbox" checked={stay} onChange={(e) => setStay(e.target.checked)} /> Stay signed in on this device</label>
        {err && <Banner tone="danger">{err}</Banner>}
        <Button variant="primary" type="submit" disabled={busy} icon={<LogIn size={18} />}>{busy ? 'Checking…' : 'Sign in'}</Button>
        <p className="text-xs text-ink-400">Accounts live only on this device. Works offline.</p>
      </form>
    </div>
  );
}

export function ChangePasswordForm({ user, forced, onDone, onCancel }: { user: User; forced?: boolean; onDone: () => void; onCancel?: () => void }) {
  const [oldPw, setOld] = useState('');
  const [n1, setN1] = useState('');
  const [n2, setN2] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (n1 !== n2) { setErr('New passwords do not match'); return; }
    const r = await changePassword(user.id, oldPw, n1);
    if (r) setErr(r); else onDone();
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      {forced && <Banner tone="warn">Welcome, {user.displayName}. Set your own password before continuing. The starter password is shared, so it is easy to guess.</Banner>}
      <Field label="Current password"><input type="password" autoComplete="current-password" value={oldPw} onChange={(e) => setOld(e.target.value)} required /></Field>
      <Field label="New password" hint="At least 8 characters"><input type="password" autoComplete="new-password" value={n1} onChange={(e) => setN1(e.target.value)} required /></Field>
      <Field label="Repeat new password"><input type="password" autoComplete="new-password" value={n2} onChange={(e) => setN2(e.target.value)} required /></Field>
      {err && <Banner tone="danger">{err}</Banner>}
      <div className="flex gap-2 justify-end">
        {onCancel && <Button type="button" onClick={onCancel}>Cancel</Button>}
        <Button variant="primary" type="submit">Save password</Button>
      </div>
    </form>
  );
}
