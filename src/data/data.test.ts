import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { changePassword, login, seedUsers, hashPassword, verifyPassword } from './auth';
import { ensureStarterData, store } from './store';
import { exportUserData, importBackup, migrateToBackup } from './backup';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

beforeEach(async () => { await db.delete(); await db.open(); await seedUsers(); });

describe('auth', () => {
  it('seed users log in with the starter password and must change it', async () => {
    for (const u of ['Greg', 'mike']) {
      const r = await login(u, 'SigP365');
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.user.mustChangePassword).toBe(true);
    }
    const r = await login('greg', 'SigP365');
    if (!r.ok) throw new Error();
    expect(await changePassword(r.user.id, 'SigP365', 'short')).toMatch(/8/);
    expect(await changePassword(r.user.id, 'SigP365', 'NewPassword1')).toBeNull();
    expect((await login('greg', 'SigP365')).ok).toBe(false);
    const r2 = await login('greg', 'NewPassword1');
    expect(r2.ok && !r2.user.mustChangePassword).toBe(true);
  }, 30000);
  it('locks out after 5 failures', async () => {
    for (let i = 0; i < 4; i++) await login('mike', 'nope');
    const fifth = await login('mike', 'nope');
    expect(!fifth.ok && fifth.error).toMatch(/Locked/);
    const blocked = await login('mike', 'SigP365');
    expect(!blocked.ok && blocked.error).toMatch(/Too many/);
  }, 30000);
  it('same password, different hashes', async () => {
    const a = await hashPassword('abc12345'), b = await hashPassword('abc12345');
    expect(a.passwordHash).not.toBe(b.passwordHash);
    expect(await verifyPassword(a, 'abc12345')).toBe(true);
    expect(await verifyPassword(a, 'abc12346')).toBe(false);
  }, 30000);
});

describe('per-user data', () => {
  it('starter data per user and isolation', async () => {
    const greg = (await db.users.get('user-greg'))!, mike = (await db.users.get('user-mike'))!;
    await ensureStarterData(greg); await ensureStarterData(mike);
    const gp = await store.profiles(greg.id);
    expect(gp).toHaveLength(2);
    await store.saveProfile({ ...gp[0]!, id: 'greg-only', name: 'Greg only' });
    const mp = await store.profiles(mike.id);
    expect(mp.find((p) => p.name === 'Greg only')).toBeUndefined();
    await store.deleteProfile(mike.id, 'greg-only');
    expect(await db.profiles.get('greg-only')).toBeDefined();
  });
  it('export, wipe, import round trip; legacy import', async () => {
    const greg = (await db.users.get('user-greg'))!;
    await ensureStarterData(greg);
    const before = await store.profiles(greg.id);
    const backup = JSON.parse(JSON.stringify(await exportUserData(greg.id, false)));
    await importBackup(migrateToBackup(backup, greg.id), greg.id, 'replace');
    const after = await store.profiles(greg.id);
    expect(after.map((p) => [p.name, p.sights.map((s) => [s.offsetUpIn, s.offsetRightIn])])).toEqual(before.map((p) => [p.name, p.sights.map((s) => [s.offsetUpIn, s.offsetRightIn])]));
    const legacy = { name: 'Old P365', opticHeight: 0.8, laserVertical: -1.1, laserHorizontal: 0, targetDist: 3, zeroDist: 30, opticClick: 1, laserClick: 1, ammo: '124gr', velocity: 1200, torque: 17 };
    const m = migrateToBackup(legacy, greg.id);
    expect(m.profiles[0]!.setup.zeroDistanceIn).toBe(360);
    expect(m.profiles[0]!.sights.map((s) => s.offsetUpIn)).toEqual([0.8, -1.1]);
    expect(() => migrateToBackup({ app: 'ZeroKit', profiles: 'x' }, greg.id)).toThrow(/Invalid file/);
  });
});

describe('genericity', () => {
  it('no gun, optic, laser or caliber names outside defaults', () => {
    const banned = /P365|Osight|TLR-8|Sig Sauer|AR-15|Streamlight|Olight|5\.56|9mm/;
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
    const offenders = walk(join(__dirname, '..')).filter((f: string) => /\.(ts|tsx)$/.test(f) && !/defaults\.ts$|\.test\.ts$|\.test\.tsx$/.test(f))
      .filter((f) => banned.test(readFileSync(f, 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '')));
    expect(offenders).toEqual([]);
  });
});
