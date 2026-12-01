import { db } from './db';
import { backupSchema, legacyProfileSchema, type Backup } from './schema';
import type { AmmoLoad, Profile } from './types';
import { SCHEMA_VERSION, nowIso, uid } from './types';
import { z } from 'zod';

const blobToDataUrl = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(b); });
const dataUrlToBlob = async (u: string) => (await fetch(u)).blob();

export async function exportUserData(userId: string, includePhotos: boolean): Promise<Backup> {
  const [profiles, ammo, zeroLog, maintenance, photos] = await Promise.all([
    db.profiles.where('userId').equals(userId).toArray(), db.ammo.where('userId').equals(userId).toArray(),
    db.zeroLog.where('userId').equals(userId).toArray(), db.maintenance.where('userId').equals(userId).toArray(),
    includePhotos ? db.photos.where('userId').equals(userId).toArray() : Promise.resolve([]),
  ]);
  return { app: 'ZeroKit', schemaVersion: SCHEMA_VERSION, exportedAt: nowIso(), profiles, ammo, zeroLog, maintenance,
    photos: await Promise.all(photos.map(async (p) => ({ id: p.id, dataUrl: await blobToDataUrl(p.blob), width: p.width, height: p.height }))) };
}

/** Migrate any supported input to the current backup shape. Throws with readable messages. */
export function migrateToBackup(raw: unknown, userId: string): Backup {
  const legacyList = Array.isArray(raw) ? raw : raw && typeof raw === 'object' && 'opticHeight' in raw ? [raw] : null;
  if (legacyList) {
    const parsed = z.array(legacyProfileSchema).safeParse(legacyList);
    if (!parsed.success) throw new Error(formatZod(parsed.error));
    const ammo: AmmoLoad[] = [];
    const profiles: Profile[] = parsed.data.map((o) => {
      const a: AmmoLoad = { id: uid(), userId, name: o.ammo ?? `${o.name} ammo`, caliber: '', bulletDiameterIn: 0.355, bulletWeightGr: 0,
        muzzleVelocityFps: o.velocity ?? 1200, bcG1: null, gravity: o.velocity != null, builtIn: false };
      ammo.push(a);
      const clicks = (v: number | undefined) => ({ kind: 'clicks' as const, unit: 'MOA' as const, clickValue: v ?? 1 });
      return {
        id: uid(), userId, name: o.name, schemaVersion: SCHEMA_VERSION, createdAt: nowIso(), updatedAt: nowIso(),
        firearm: { make: '', model: o.name, caliber: '', barrelLengthIn: 0 },
        sights: [
          { id: uid(), kind: 'optic', name: 'Optic', offsetUpIn: o.opticHeight, offsetRightIn: 0, isPrimary: true,
            elevation: { ...clicks(o.opticClick), cwMoves: 'up' }, windage: { ...clicks(o.opticClick), cwMoves: 'right' }, power: { type: 'none' } },
          ...(o.laserVertical != null ? [{ id: uid(), kind: 'laser' as const, name: 'Laser', offsetUpIn: o.laserVertical, offsetRightIn: o.laserHorizontal ?? 0,
            laserMode: 'convergent' as const, elevation: { ...clicks(o.laserClick), cwMoves: 'up' as const }, windage: { ...clicks(o.laserClick), cwMoves: 'left' as const }, power: { type: 'none' as const } }] : []),
        ],
        ammoId: a.id,
        setup: { boreSightDistanceIn: o.targetDist * 12, zeroDistanceIn: o.zeroDist * 12, mountTorqueInLb: o.torque },
        roundCount: 0,
      };
    });
    return { app: 'ZeroKit', schemaVersion: SCHEMA_VERSION, exportedAt: nowIso(), profiles, ammo, zeroLog: [], maintenance: [], photos: [] };
  }
  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success) throw new Error(formatZod(parsed.error));
  if (parsed.data.schemaVersion > SCHEMA_VERSION) throw new Error('This backup is from a newer version of ZeroKit');
  return parsed.data;
}

function formatZod(e: z.ZodError) {
  return 'Invalid file:\n' + e.issues.slice(0, 8).map((i) => `• ${i.path.join('.') || '(root)'}: ${i.message}`).join('\n');
}

/** Import into this user. merge: new ids for everything (references remapped). replace: wipe this user's data first. */
export async function importBackup(b: Backup, userId: string, mode: 'merge' | 'replace') {
  const map = new Map<string, string>();
  const nid = (old: string) => { if (!map.has(old)) map.set(old, uid()); return map.get(old)!; };
  const re = <T extends { id: string; userId: string }>(o: T): T => ({ ...o, id: nid(o.id), userId });
  const ammo = b.ammo.map(re);
  const profiles = b.profiles.map((p) => {
    const sights = p.sights.map((s) => ({ ...s, id: nid(s.id) }));
    return { ...re(p), sights, ammoId: nid(p.ammoId), lastZero: p.lastZero ? { ...p.lastZero, sightId: nid(p.lastZero.sightId), ammoId: nid(p.lastZero.ammoId) } : undefined };
  });
  const photos = await Promise.all(b.photos.map(async (ph) => ({ id: nid(ph.id), userId, blob: await dataUrlToBlob(ph.dataUrl), width: ph.width, height: ph.height })));
  const zeroLog = b.zeroLog.map((e) => ({ ...re(e), profileId: nid(e.profileId), sightId: nid(e.sightId),
    photoId: e.photoId && b.photos.some((p) => p.id === e.photoId) ? nid(e.photoId) : undefined, confirmsEntryId: e.confirmsEntryId ? nid(e.confirmsEntryId) : undefined }));
  const maintenance = b.maintenance.map((e) => ({ ...re(e), profileId: nid(e.profileId), sightId: e.sightId ? nid(e.sightId) : undefined }));
  await db.transaction('rw', [db.profiles, db.ammo, db.zeroLog, db.maintenance, db.photos], async () => {
    if (mode === 'replace')
      for (const t of [db.profiles, db.ammo, db.zeroLog, db.maintenance, db.photos]) await t.where('userId').equals(userId).delete();
    await db.ammo.bulkAdd(ammo); await db.profiles.bulkAdd(profiles as Profile[]); await db.photos.bulkAdd(photos);
    await db.zeroLog.bulkAdd(zeroLog); await db.maintenance.bulkAdd(maintenance);
  });
  return { profiles: profiles.length, ammo: ammo.length, log: zeroLog.length + maintenance.length };
}
