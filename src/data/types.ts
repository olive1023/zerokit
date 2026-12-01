import type { AngleUnit } from '../core/angles';

export const SCHEMA_VERSION = 1;

export type CwElevation = 'up' | 'down';
export type CwWindage = 'left' | 'right';

export type Axis<D extends string> =
  | { kind: 'clicks'; unit: AngleUnit; clickValue: number; cwMoves: D }
  | { kind: 'setScrew'; unit: AngleUnit; perFullTurn: number | null; cwMoves: D }
  | { kind: 'none' };

export type Power =
  | { type: 'replaceable'; model: string; installedAt: string; replaceEveryDays: number }
  | { type: 'rechargeable'; lastChargedAt: string; chargeEveryDays: number }
  | { type: 'none' };

export type LaserMode = 'parallel' | 'convergent';

export interface Sight {
  id: string;
  kind: 'optic' | 'laser';
  name: string;
  model?: string;
  /** signed, + above bore */
  offsetUpIn: number;
  /** signed, + right of bore */
  offsetRightIn: number;
  isPrimary?: boolean;
  laserMode?: LaserMode;
  elevation: Axis<CwElevation>;
  windage: Axis<CwWindage>;
  power: Power;
  mountTorqueInLb?: number;
}

export interface Profile {
  id: string;
  userId: string;
  name: string;
  schemaVersion: number;
  createdAt: string;
  updatedAt: string;
  firearm: { make: string; model: string; caliber: string; barrelLengthIn: number };
  sights: Sight[];
  ammoId: string;
  ammoLot?: string;
  setup: {
    boreSightDistanceIn: number;
    zeroDistanceIn: number;
    boreSighterAdapter?: string;
    mountTorqueInLb?: number;
    torqueCheckEveryRounds?: number;
  };
  roundCount: number;
  lastZero?: { date: string; distanceIn: number; sightId: string; ammoId: string; ammoLot?: string };
}

export interface AmmoLoad {
  id: string;
  userId: string;
  name: string;
  caliber: string;
  bulletDiameterIn: number;
  bulletWeightGr: number;
  muzzleVelocityFps: number;
  /** null = no drag (pure gravity) */
  bcG1: number | null;
  /** false = pure geometry, no drop at all */
  gravity: boolean;
  builtIn: boolean;
  notes?: string;
}

export interface Pt {
  x: number;
  y: number;
}

export interface ZeroLogEntry {
  id: string;
  userId: string;
  profileId: string;
  sightId: string;
  sightName: string;
  date: string;
  distanceIn: number;
  ammoName: string;
  ammoLot?: string;
  shots: Pt[];
  excludedShotIdx: number[];
  mpi: Pt;
  extremeSpreadIn: number;
  meanRadiusIn: number;
  correctionText: string[];
  photoId?: string;
  confirmsEntryId?: string;
  notes?: string;
}

export type MaintenanceKind = 'battery' | 'torque' | 'rounds' | 'clean' | 'remount' | 'other';
export interface MaintenanceEvent {
  id: string;
  userId: string;
  profileId: string;
  sightId?: string;
  date: string;
  kind: MaintenanceKind;
  value?: number;
  notes?: string;
}

export interface PhotoRec {
  id: string;
  userId: string;
  blob: Blob;
  width: number;
  height: number;
}

export interface User {
  id: string;
  username: string;
  displayName: string;
  isAdmin: boolean;
  passwordSalt: string;
  passwordHash: string;
  iterations: number;
  mustChangePassword: boolean;
  createdAt: string;
  failedAttempts: number;
  lockedUntil?: number;
  seededStarterData?: boolean;
}

export const uid = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
export const nowIso = () => new Date().toISOString();
export const today = () => new Date().toISOString().slice(0, 10);
