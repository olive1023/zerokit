import { useCallback, useEffect, useRef, useState, Component, type ReactNode } from 'react';
import { BookOpen, ClipboardCheck, Crosshair, LineChart, ListChecks, LogOut, Settings, Target, ShieldAlert, Users } from 'lucide-react';
import { db } from './data/db';
import { seedUsers } from './data/auth';
import type { User } from './data/types';
import { AppProvider, useApp, ls, ss } from './state';
import { ChangePasswordForm, LoginScreen } from './features/auth/Login';
import { ProfilesTab } from './features/profiles/Profiles';
import { TargetsTab } from './features/targets/Targets';
import { TrajectoryTab } from './features/trajectory/Trajectory';
import { AnalyzerTab } from './features/analyzer/Analyzer';
import { LogTab, useReminders } from './features/log/Log';
import { SettingsTab } from './features/settings/Settings';
import { ChecklistDrawer } from './features/checklist/Checklist';
import { Banner, Button, Modal, Segmented } from './ui/kit';
import { UpdateToast } from './ui/UpdateToast';

type Tab = 'profiles' | 'targets' | 'trajectory' | 'analyzer' | 'log' | 'settings';
const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: 'profiles', label: 'Profiles', icon: <Users size={20} /> },
  { id: 'targets', label: 'Targets', icon: <Target size={20} /> },
  { id: 'trajectory', label: 'Trajectory', icon: <LineChart size={20} /> },
  { id: 'analyzer', label: 'Analyzer', icon: <Crosshair size={20} /> },
  { id: 'log', label: 'Log', icon: <BookOpen size={20} /> },
  { id: 'settings', label: 'Settings', icon: <Settings size={20} /> },
];

class TabBoundary extends Component<{ children: ReactNode; name: string }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  render() {
    if (!this.state.err) return this.props.children;
    const details = `${this.props.name}: ${this.state.err.message}\n${this.state.err.stack ?? ''}`;
    return (
      <Banner tone="danger" action={<Button small onClick={() => navigator.clipboard?.writeText(details)}>Copy error details</Button>}>
        Something went wrong in {this.props.name}. Your saved data is safe. <button className="underline" onClick={() => this.setState({ err: null })}>Try again</button>
      </Banner>
    );
  }
}

function SafetyNotice({ onAccept }: { onAccept: () => void }) {
  return (
    <Modal title="Before you start">
      <div className="flex flex-col gap-3 text-sm">
        <div className="flex gap-3"><ShieldAlert className="text-amber-400 shrink-0" />
          <ul className="list-disc pl-4 flex flex-col gap-1.5">
            <li>ZeroKit helps you align sights. Always confirm your zero with live fire.</li>
            <li>Follow your range's rules and the four rules of firearm safety.</li>
            <li>Bore-sight only with an empty chamber and no magazine.</li>
            <li>Remove the bore sighter from the muzzle before handling live ammo.</li>
            <li>Check measurements, click values and torque specs against your manuals.</li>
          </ul>
        </div>
        <Button variant="primary" onClick={onAccept}>I understand</Button>
      </div>
    </Modal>
  );
}

function Shell() {
  const { user, profiles, active, setActive, units, setPrefs, logout, prefs } = useApp();
  const [tab, setTab] = useState<Tab>(() => (ss.get('zk:tab') as Tab) || 'profiles');
  const [drawer, setDrawer] = useState(false);
  const [safety, setSafety] = useState(() => !ls.get<boolean>(`zk:safety:${user.id}`, false));
  const reminders = useReminders();
  useEffect(() => ss.set('zk:tab', tab), [tab]);

  // Idle auto-lock
  const last = useRef(Date.now());
  useEffect(() => {
    const bump = () => (last.current = Date.now());
    const evs = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const t = setInterval(() => { if (Date.now() - last.current > prefs.idleMinutes * 60_000) logout(); }, 15_000);
    return () => { evs.forEach((e) => window.removeEventListener(e, bump)); clearInterval(t); };
  }, [prefs.idleMinutes, logout]);

  const urgent = reminders.filter((r) => r.level === 'overdue').length;
  return (
    <div className="min-h-full flex flex-col lg:flex-row">
      <nav aria-label="Main" className="hidden lg:flex flex-col w-56 border-r border-ink-700 bg-ink-950 p-3 gap-1 sticky top-0 h-screen">
        <div className="flex items-center gap-2 px-2 py-3 mb-2"><Crosshair className="text-amber-400" /><span className="font-bold tracking-wider">ZeroKit</span></div>
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}
            className={`flex items-center gap-3 px-3 min-h-[44px] rounded-md text-sm ${tab === t.id ? 'bg-amber-500/15 text-amber-400' : 'text-ink-300 hover:bg-ink-800'}`}>
            {t.icon}{t.label}{t.id === 'log' && reminders.length > 0 && <span className={`ml-auto text-xs rounded-full px-1.5 ${urgent ? 'bg-danger text-white' : 'bg-amber-500 text-ink-950'}`}>{reminders.length}</span>}
          </button>
        ))}
      </nav>
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 bg-ink-900/95 backdrop-blur border-b border-ink-700 px-3 sm:px-4 py-2 flex items-center gap-2 flex-wrap">
          <Crosshair className="text-amber-400 lg:hidden" size={22} />
          <select aria-label="Active profile" className="flex-1 min-w-[160px] max-w-md" value={active?.id ?? ''} onChange={(e) => setActive(e.target.value)}>
            {profiles.length === 0 && <option value="">No profiles</option>}
            {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <Segmented ariaLabel="Units" value={units} onChange={(u) => setPrefs({ units: u })} options={[{ value: 'imperial', label: 'in' }, { value: 'metric', label: 'cm' }]} />
          <Button small icon={<ListChecks size={16} />} onClick={() => setDrawer(true)} aria-label="Open checklist"><span className="hidden sm:inline">Checklist</span></Button>
          <Button small variant="ghost" icon={<LogOut size={16} />} onClick={logout} aria-label="Sign out"><span className="hidden sm:inline">{user.displayName}</span></Button>
        </header>
        <main className="flex-1 p-3 sm:p-4 pb-24 lg:pb-6">
          {reminders.length > 0 && tab !== 'log' && (
            <div className="mb-3"><Banner tone={urgent ? 'danger' : 'warn'} action={<Button small onClick={() => setTab('log')}>View</Button>}>
              {reminders[0]!.title}{reminders.length > 1 ? ` (+${reminders.length - 1} more)` : ''}
            </Banner></div>
          )}
          <TabBoundary key={tab} name={TABS.find((t) => t.id === tab)!.label}>
            {tab === 'profiles' && <ProfilesTab />}
            {tab === 'targets' && <TargetsTab />}
            {tab === 'trajectory' && <TrajectoryTab />}
            {tab === 'analyzer' && <AnalyzerTab />}
            {tab === 'log' && <LogTab />}
            {tab === 'settings' && <SettingsTab />}
          </TabBoundary>
        </main>
      </div>
      <nav aria-label="Main" className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-ink-950 border-t border-ink-700 grid grid-cols-6 pb-[env(safe-area-inset-bottom)]">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined} className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[56px] text-[10px] ${tab === t.id ? 'text-amber-400' : 'text-ink-400'}`}>
            {t.icon}{t.label}
            {t.id === 'log' && reminders.length > 0 && <span className={`absolute top-1.5 right-[22%] h-2 w-2 rounded-full ${urgent ? 'bg-danger' : 'bg-amber-500'}`} />}
          </button>
        ))}
      </nav>
      <button onClick={() => setDrawer(true)} className="lg:hidden fixed right-3 bottom-[72px] z-20 h-12 w-12 rounded-full bg-amber-500 text-ink-950 shadow-xl flex items-center justify-center" aria-label="Open checklist"><ClipboardCheck /></button>
      <ChecklistDrawer open={drawer} onClose={() => setDrawer(false)} />
      {safety && <SafetyNotice onAccept={() => { ls.set(`zk:safety:${user.id}`, true); setSafety(false); }} />}
    </div>
  );
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    (async () => {
      try { await navigator.storage?.persist?.(); } catch { /* ignore */ }
      await seedUsers();
      const id = ss.get('zk:session') ?? ls.get<string | null>('zk:stay', null);
      if (id) { const u = await db.users.get(id); if (u) setUser(u); }
      setReady(true);
    })();
  }, []);
  const logout = useCallback(() => { ss.del('zk:session'); ls.del('zk:stay'); setUser(null); }, []);
  if (!ready) return <div className="p-8 text-ink-400">Loading…</div>;
  if (!user) return <><LoginScreen onLogin={(u, stay) => { ss.set('zk:session', u.id); if (stay) ls.set('zk:stay', u.id); setUser(u); }} /><UpdateToast /></>;
  if (user.mustChangePassword)
    return (
      <div className="min-h-full flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-ink-850 border border-ink-700 rounded-2xl p-6">
          <h1 className="text-lg font-semibold mb-4">Set your password</h1>
          <ChangePasswordForm user={user} forced onDone={async () => setUser((await db.users.get(user.id)) ?? null)} onCancel={logout} />
        </div>
      </div>
    );
  return <AppProvider user={user} onLogout={logout}><Shell /><UpdateToast /></AppProvider>;
}
