import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { UnitSystem } from './core/units';
import type { AmmoLoad, Profile, User } from './data/types';
import { store, ensureStarterData } from './data/store';
import { db } from './data/db';

export const ls = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  del(k: string) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
export const ss = {
  get(k: string) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { sessionStorage.setItem(k, v); } catch { /* ignore */ } },
  del(k: string) { try { sessionStorage.removeItem(k); } catch { /* ignore */ } },
};

export interface Prefs { units: UnitSystem; activeProfileId?: string; idleMinutes: number; lastExportAt?: string; snoozed?: Record<string, number> }
const defaultPrefs: Prefs = { units: 'imperial', idleMinutes: 30 };

interface Ctx {
  user: User;
  prefs: Prefs;
  setPrefs: (p: Partial<Prefs>) => void;
  units: UnitSystem;
  profiles: Profile[];
  ammo: AmmoLoad[];
  active: Profile | undefined;
  activeAmmo: AmmoLoad | undefined;
  setActive: (id: string) => void;
  refresh: () => Promise<void>;
  saveProfile: (p: Profile) => Promise<void>;
  logout: () => void;
  ammoById: (id: string) => AmmoLoad | undefined;
}

const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp outside provider');
  return c;
};

export function AppProvider({ user, onLogout, children }: { user: User; onLogout: () => void; children: ReactNode }) {
  const key = `zk:prefs:${user.id}`;
  const [prefs, setPrefsState] = useState<Prefs>(() => ({ ...defaultPrefs, ...ls.get<Partial<Prefs>>(key, {}) }));
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [ammo, setAmmo] = useState<AmmoLoad[]>([]);
  const [ready, setReady] = useState(false);

  const setPrefs = useCallback((p: Partial<Prefs>) => setPrefsState((old) => { const n = { ...old, ...p }; ls.set(key, n); return n; }), [key]);

  const refresh = useCallback(async () => {
    const [p, a] = await Promise.all([store.profiles(user.id), store.ammo(user.id)]);
    setProfiles(p); setAmmo(a);
  }, [user.id]);

  useEffect(() => {
    (async () => {
      const fresh = await db.users.get(user.id);
      if (fresh) await ensureStarterData(fresh);
      await refresh();
      setReady(true);
    })();
  }, [user.id, refresh]);

  const active = profiles.find((p) => p.id === prefs.activeProfileId) ?? profiles[0];
  const value = useMemo<Ctx>(() => ({
    user, prefs, setPrefs, units: prefs.units, profiles, ammo, active,
    activeAmmo: active ? ammo.find((a) => a.id === active.ammoId) : undefined,
    setActive: (id) => setPrefs({ activeProfileId: id }),
    refresh,
    saveProfile: async (p) => { await store.saveProfile(p); await refresh(); },
    logout: onLogout,
    ammoById: (id) => ammo.find((a) => a.id === id),
  }), [user, prefs, setPrefs, profiles, ammo, active, refresh, onLogout]);

  if (!ready) return <div className="p-8 text-ink-400">Loading…</div>;
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
