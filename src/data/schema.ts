import { z } from 'zod';

const angleUnit = z.enum(['MOA', 'MIL']);
const axis = <T extends [string, ...string[]]>(dirs: T) =>
  z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('clicks'), unit: angleUnit, clickValue: z.number().positive(), cwMoves: z.enum(dirs) }),
    z.object({ kind: z.literal('setScrew'), unit: angleUnit, perFullTurn: z.number().positive().nullable(), cwMoves: z.enum(dirs) }),
    z.object({ kind: z.literal('none') }),
  ]);
const power = z.discriminatedUnion('type', [
  z.object({ type: z.literal('replaceable'), model: z.string(), installedAt: z.string(), replaceEveryDays: z.number().int().positive() }),
  z.object({ type: z.literal('rechargeable'), lastChargedAt: z.string(), chargeEveryDays: z.number().int().positive() }),
  z.object({ type: z.literal('none') }),
]);
export const sightSchema = z.object({
  id: z.string(), kind: z.enum(['optic', 'laser']), name: z.string().min(1), model: z.string().optional(),
  offsetUpIn: z.number().finite(), offsetRightIn: z.number().finite(), isPrimary: z.boolean().optional(),
  laserMode: z.enum(['parallel', 'convergent']).optional(),
  elevation: axis(['up', 'down']), windage: axis(['left', 'right']), power, mountTorqueInLb: z.number().optional(),
});
export const profileSchema = z.object({
  id: z.string(), userId: z.string(), name: z.string().min(1), schemaVersion: z.number().int(),
  createdAt: z.string(), updatedAt: z.string(),
  firearm: z.object({ make: z.string(), model: z.string(), caliber: z.string(), barrelLengthIn: z.number() }),
  sights: z.array(sightSchema), ammoId: z.string(), ammoLot: z.string().optional(),
  setup: z.object({ boreSightDistanceIn: z.number().positive(), zeroDistanceIn: z.number().positive(),
    boreSighterAdapter: z.string().optional(), mountTorqueInLb: z.number().optional(), torqueCheckEveryRounds: z.number().optional() }),
  roundCount: z.number().int().nonnegative(),
  lastZero: z.object({ date: z.string(), distanceIn: z.number(), sightId: z.string(), ammoId: z.string(), ammoLot: z.string().optional() }).optional(),
});
export const ammoSchema = z.object({
  id: z.string(), userId: z.string(), name: z.string().min(1), caliber: z.string(), bulletDiameterIn: z.number().positive(),
  bulletWeightGr: z.number().nonnegative(), muzzleVelocityFps: z.number().positive(), bcG1: z.number().positive().nullable(),
  gravity: z.boolean(), builtIn: z.boolean(), notes: z.string().optional(),
});
const pt = z.object({ x: z.number(), y: z.number() });
export const zeroSchema = z.object({
  id: z.string(), userId: z.string(), profileId: z.string(), sightId: z.string(), sightName: z.string(), date: z.string(),
  distanceIn: z.number(), ammoName: z.string(), ammoLot: z.string().optional(), shots: z.array(pt), excludedShotIdx: z.array(z.number()),
  mpi: pt, extremeSpreadIn: z.number(), meanRadiusIn: z.number(), correctionText: z.array(z.string()),
  photoId: z.string().optional(), confirmsEntryId: z.string().optional(), notes: z.string().optional(),
});
export const maintSchema = z.object({
  id: z.string(), userId: z.string(), profileId: z.string(), sightId: z.string().optional(), date: z.string(),
  kind: z.enum(['battery', 'torque', 'rounds', 'clean', 'remount', 'other']), value: z.number().optional(), notes: z.string().optional(),
});
export const backupSchema = z.object({
  app: z.literal('ZeroKit'), schemaVersion: z.number().int(), exportedAt: z.string(),
  profiles: z.array(profileSchema), ammo: z.array(ammoSchema),
  zeroLog: z.array(zeroSchema).default([]), maintenance: z.array(maintSchema).default([]),
  photos: z.array(z.object({ id: z.string(), dataUrl: z.string(), width: z.number(), height: z.number() })).default([]),
});
export type Backup = z.infer<typeof backupSchema>;

/** v0: the original flat profile format (distances in feet, offsets in inches, laserVertical + = above bore). */
export const legacyProfileSchema = z.object({
  name: z.string(), opticHeight: z.number(), laserVertical: z.number().optional(), laserHorizontal: z.number().optional(),
  targetDist: z.number(), zeroDist: z.number(), opticClick: z.number().optional(), laserClick: z.number().optional(),
  ammo: z.string().optional(), velocity: z.number().optional(), torque: z.number().optional(),
});
