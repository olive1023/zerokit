import type Dexie from 'dexie';
import { db } from './db';
import { SEED_USERS } from './defaults';
import type { User } from './types';
import { uid, nowIso } from './types';

export const ITERATIONS = 310000;
const enc = new TextEncoder();
const toB64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function hashPassword(pw: string, saltB64?: string, iterations = ITERATIONS) {
  const salt = saltB64 ? fromB64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return { passwordSalt: toB64(salt), passwordHash: toB64(new Uint8Array(bits)), iterations };
}

function constantTimeEq(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function verifyPassword(user: Pick<User, 'passwordSalt' | 'passwordHash' | 'iterations'>, pw: string) {
  const h = await hashPassword(pw, user.passwordSalt, user.iterations);
  return constantTimeEq(h.passwordHash, user.passwordHash);
}

export async function seedUsers() {
  if ((await db.users.count()) > 0) return;
  await db.users.bulkAdd(SEED_USERS.map((u) => ({ ...u, createdAt: nowIso() })));
}

export const lockoutMs = (failed: number) => (failed < 5 ? 0 : Math.min(30_000 * 2 ** (failed - 5), 15 * 60_000));

export type LoginResult = { ok: true; user: User } | { ok: false; error: string };

export async function login(username: string, pw: string, now = Date.now()): Promise<LoginResult> {
  const user = await db.users.where('username').equals(username.trim().toLowerCase()).first();
  if (!user) return { ok: false, error: 'Wrong username or password' };
  if (user.lockedUntil && user.lockedUntil > now)
    return { ok: false, error: `Too many attempts. Try again in ${Math.ceil((user.lockedUntil - now) / 1000)} s` };
  if (await verifyPassword(user, pw)) {
    await db.users.update(user.id, { failedAttempts: 0, lockedUntil: undefined });
    return { ok: true, user: { ...user, failedAttempts: 0 } };
  }
  const failed = user.failedAttempts + 1;
  const ms = lockoutMs(failed);
  await db.users.update(user.id, { failedAttempts: failed, lockedUntil: ms ? now + ms : undefined });
  return { ok: false, error: ms ? `Wrong password. Locked for ${Math.round(ms / 1000)} s` : 'Wrong username or password' };
}

export async function changePassword(userId: string, oldPw: string, newPw: string): Promise<string | null> {
  const user = await db.users.get(userId);
  if (!user) return 'User not found';
  if (!(await verifyPassword(user, oldPw))) return 'Current password is wrong';
  if (newPw.length < 8) return 'New password must be at least 8 characters';
  if (newPw === oldPw) return 'New password must be different';
  await db.users.update(userId, { ...(await hashPassword(newPw)), mustChangePassword: false });
  return null;
}

export async function adminResetPassword(userId: string, tempPw: string) {
  if (tempPw.length < 8) throw new Error('Temporary password must be at least 8 characters');
  await db.users.update(userId, { ...(await hashPassword(tempPw)), mustChangePassword: true, failedAttempts: 0, lockedUntil: undefined });
}

export async function createUser(username: string, displayName: string, tempPw: string, isAdmin = false) {
  const u = username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{2,32}$/.test(u)) throw new Error('Username: 2-32 letters, numbers, . _ -');
  if (await db.users.where('username').equals(u).first()) throw new Error('That username exists');
  if (tempPw.length < 8) throw new Error('Temporary password must be at least 8 characters');
  const user: User = { id: uid(), username: u, displayName: displayName || username, isAdmin, ...(await hashPassword(tempPw)),
    mustChangePassword: true, createdAt: nowIso(), failedAttempts: 0 };
  await db.users.add(user);
  return user;
}

export async function deleteUserAndData(userId: string) {
  await db.transaction('rw', [db.users, db.profiles, db.ammo, db.zeroLog, db.maintenance, db.photos], async () => {
    for (const t of [db.profiles, db.ammo, db.zeroLog, db.maintenance, db.photos] as const)
      await (t as unknown as Dexie.Table<{ id: string; userId: string }, string>).where('userId').equals(userId).delete();
    await db.users.delete(userId);
  });
}
