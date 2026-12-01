/**
 * DataStore: the only module UI code uses to read/write data. Every call is scoped to one user.
 * Swap this implementation for a backend (e.g. Supabase) later without touching screens.
 */
import { db } from './db';
import { AMMO_PRESETS, starterProfiles } from './defaults';
import type { AmmoLoad, MaintenanceEvent, PhotoRec, Profile, User, ZeroLogEntry } from './types';
import { SCHEMA_VERSION, nowIso, uid } from './types';

export async function ensureStarterData(user: User) {
  if (user.seededStarterData) return;
  const ammo: AmmoLoad[] = AMMO_PRESETS.map((a) => ({ ...a, id: uid(), userId: user.id }));
  const profiles: Profile[] = starterProfiles().map(({ ammoName, ...p }) => ({
    ...p, id: uid(), userId: user.id, schemaVersion: SCHEMA_VERSION, createdAt: nowIso(), updatedAt: nowIso(),
    ammoId: ammo.find((a) => a.name === ammoName)?.id ?? ammo[0]!.id,
  }));
  await db.transaction('rw', [db.ammo, db.profiles, db.users], async () => {
    await db.ammo.bulkAdd(ammo);
    await db.profiles.bulkAdd(profiles);
    await db.users.update(user.id, { seededStarterData: true });
  });
}

export const store = {
  profiles: (userId: string) => db.profiles.where('userId').equals(userId).sortBy('name'),
  saveProfile: (p: Profile) => db.profiles.put({ ...p, updatedAt: nowIso() }),
  deleteProfile: async (userId: string, id: string) => {
    const p = await db.profiles.get(id);
    if (!p || p.userId !== userId) return;
    await db.transaction('rw', [db.profiles, db.zeroLog, db.maintenance], async () => {
      await db.zeroLog.where('profileId').equals(id).delete();
      await db.maintenance.where('profileId').equals(id).delete();
      await db.profiles.delete(id);
    });
  },
  duplicateProfile: async (p: Profile) => {
    const copy: Profile = { ...structuredClone(p), id: uid(), name: `${p.name} (copy)`, createdAt: nowIso(), updatedAt: nowIso(),
      sights: p.sights.map((s) => ({ ...structuredClone(s), id: uid() })), lastZero: undefined, roundCount: 0 };
    await db.profiles.add(copy);
    return copy;
  },
  ammo: (userId: string) => db.ammo.where('userId').equals(userId).sortBy('name'),
  saveAmmo: (a: AmmoLoad) => db.ammo.put(a),
  deleteAmmo: async (userId: string, id: string) => {
    const a = await db.ammo.get(id);
    if (a?.userId === userId) await db.ammo.delete(id);
  },
  zeroLog: (userId: string, profileId: string) =>
    db.zeroLog.where('profileId').equals(profileId).filter((e) => e.userId === userId).reverse().sortBy('date'),
  addZero: (e: ZeroLogEntry) => db.zeroLog.add(e),
  updateZero: (id: string, patch: Partial<ZeroLogEntry>) => db.zeroLog.update(id, patch),
  deleteZero: async (userId: string, id: string) => {
    const e = await db.zeroLog.get(id);
    if (e?.userId !== userId) return;
    if (e.photoId) await db.photos.delete(e.photoId);
    await db.zeroLog.delete(id);
  },
  maintenance: (userId: string, profileId: string) =>
    db.maintenance.where('profileId').equals(profileId).filter((e) => e.userId === userId).reverse().sortBy('date'),
  addMaintenance: (e: MaintenanceEvent) => db.maintenance.add(e),
  deleteMaintenance: async (userId: string, id: string) => {
    const e = await db.maintenance.get(id);
    if (e?.userId === userId) await db.maintenance.delete(id);
  },
  addPhoto: (p: PhotoRec) => db.photos.add(p),
  photo: async (userId: string, id: string) => {
    const p = await db.photos.get(id);
    return p?.userId === userId ? p : undefined;
  },
  users: () => db.users.toArray(),
};
