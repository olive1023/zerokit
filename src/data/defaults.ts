import type { AmmoLoad, Profile, Sight, User } from './types';

/**
 * Seed data. These are ordinary starter records: users can edit or delete them.
 * Seed users' passwords are stored only as PBKDF2 hashes (scripts/hash-password.mjs).
 * Both must change their password on first sign-in.
 */
export const SEED_USERS: Omit<User, 'createdAt'>[] = [
  { id: 'user-greg', username: 'greg', displayName: 'Greg', isAdmin: true,
    passwordSalt: '6m4UHP/l4G9sLIRLyR3hUQ==', passwordHash: 'PKIA47po9wR4hiD8jIdCDo7z/sf4CP3FuU/By2U4prc=',
    iterations: 310000, mustChangePassword: true, failedAttempts: 0 },
  { id: 'user-mike', username: 'mike', displayName: 'Mike', isAdmin: false,
    passwordSalt: 'aeNfSouaXOu7KuHmrdnFgA==', passwordHash: '866xSLYm+FFp0SezHGkZcxIYBqw7I767Dzet/uJgExk=',
    iterations: 310000, mustChangePassword: true, failedAttempts: 0 },
];

/** Built-in ammo presets. Velocities and BCs are approximate: chronograph and check the box. */
export const AMMO_PRESETS: Omit<AmmoLoad, 'id' | 'userId'>[] = [
  { name: '9mm 115gr FMJ', caliber: '9mm', bulletDiameterIn: 0.355, bulletWeightGr: 115, muzzleVelocityFps: 1150, bcG1: 0.14, gravity: true, builtIn: true },
  { name: '9mm 124gr +P JHP', caliber: '9mm', bulletDiameterIn: 0.355, bulletWeightGr: 124, muzzleVelocityFps: 1200, bcG1: 0.15, gravity: true, builtIn: true },
  { name: '9mm 147gr JHP', caliber: '9mm', bulletDiameterIn: 0.355, bulletWeightGr: 147, muzzleVelocityFps: 950, bcG1: 0.18, gravity: true, builtIn: true },
  { name: '5.56 55gr FMJ', caliber: '5.56 NATO', bulletDiameterIn: 0.224, bulletWeightGr: 55, muzzleVelocityFps: 3100, bcG1: 0.24, gravity: true, builtIn: true },
  { name: 'Pure geometry / no drop', caliber: 'any', bulletDiameterIn: 0.355, bulletWeightGr: 0, muzzleVelocityFps: 1200, bcG1: null, gravity: false, builtIn: true },
];

type StarterProfile = Omit<Profile, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'ammoId' | 'schemaVersion'> & { ammoName: string };

const todayIso = () => new Date().toISOString().slice(0, 10);

export function starterProfiles(): StarterProfile[] {
  const s = (x: Omit<Sight, 'id'>): Sight => ({ ...x, id: crypto.randomUUID() });
  return [
    {
      name: 'Sig P365 X-Macro (Osight + TLR-8 Sub)',
      firearm: { make: 'Sig Sauer', model: 'P365 X-Macro', caliber: '9mm', barrelLengthIn: 3.1 },
      sights: [
        s({ kind: 'optic', name: 'Osight', model: 'Olight Osight', offsetUpIn: 0.8, offsetRightIn: 0, isPrimary: true,
          elevation: { kind: 'clicks', unit: 'MOA', clickValue: 1, cwMoves: 'up' },
          windage: { kind: 'clicks', unit: 'MOA', clickValue: 1, cwMoves: 'right' },
          power: { type: 'rechargeable', lastChargedAt: todayIso(), chargeEveryDays: 30 }, mountTorqueInLb: 17 }),
        s({ kind: 'laser', name: 'TLR-8 Sub laser', model: 'Streamlight TLR-8 Sub', offsetUpIn: -1.1, offsetRightIn: 0, laserMode: 'convergent',
          elevation: { kind: 'setScrew', unit: 'MOA', perFullTurn: null, cwMoves: 'up' },
          windage: { kind: 'setScrew', unit: 'MOA', perFullTurn: null, cwMoves: 'left' },
          power: { type: 'replaceable', model: 'CR123A', installedAt: todayIso(), replaceEveryDays: 365 } }),
      ],
      ammoName: '9mm 124gr +P JHP',
      setup: { boreSightDistanceIn: 36, zeroDistanceIn: 360, boreSighterAdapter: '9mm', mountTorqueInLb: 17, torqueCheckEveryRounds: 500 },
      roundCount: 0,
    },
    {
      name: 'AR-15 5.56 (Lower 1/3 optic + side IR laser)',
      firearm: { make: 'Generic', model: 'AR-15', caliber: '5.56 NATO', barrelLengthIn: 16 },
      sights: [
        s({ kind: 'optic', name: 'Red dot', offsetUpIn: 2.91, offsetRightIn: 0, isPrimary: true,
          elevation: { kind: 'clicks', unit: 'MOA', clickValue: 0.5, cwMoves: 'up' },
          windage: { kind: 'clicks', unit: 'MOA', clickValue: 0.5, cwMoves: 'right' },
          power: { type: 'replaceable', model: 'CR2032', installedAt: todayIso(), replaceEveryDays: 365 } }),
        s({ kind: 'laser', name: 'IR laser', offsetUpIn: 1.2, offsetRightIn: 1.5, laserMode: 'convergent',
          elevation: { kind: 'clicks', unit: 'MOA', clickValue: 0.5, cwMoves: 'up' },
          windage: { kind: 'clicks', unit: 'MOA', clickValue: 0.5, cwMoves: 'right' },
          power: { type: 'replaceable', model: 'CR123A', installedAt: todayIso(), replaceEveryDays: 365 } }),
      ],
      ammoName: '5.56 55gr FMJ',
      setup: { boreSightDistanceIn: 360, zeroDistanceIn: 1800, boreSighterAdapter: '5.56 / .223', mountTorqueInLb: 18, torqueCheckEveryRounds: 500 },
      roundCount: 0,
    },
  ];
}
