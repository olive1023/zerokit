import type { AmmoLoad, Profile, Pt, Sight } from '../data/types';
import type { BallisticInput } from './ballistics';
import { dropsBelowBore } from './ballistics';
import { markOnTarget, bulletVsSight } from './sightGeom';

export const ballisticOf = (a: Pick<AmmoLoad, 'muzzleVelocityFps' | 'bcG1' | 'gravity'> | undefined): BallisticInput =>
  a ? { muzzleVelocityFps: a.muzzleVelocityFps, bcG1: a.bcG1, gravity: a.gravity } : { muzzleVelocityFps: 1000, bcG1: null, gravity: false };

export interface Mark { sight: Sight; pos: Pt }

/** Every sight's mark on a bore-sight target at distance D (bore dot = origin). */
export function marksAt(sights: Sight[], b: BallisticInput, distanceIn: number, zeroIn: number): Mark[] {
  const dropZ = dropsBelowBore(b, [zeroIn])[0]!.yIn;
  return sights.map((s) => ({ sight: s, pos: markOnTarget(s, distanceIn, zeroIn, dropZ) }));
}

export interface TrajRow {
  xIn: number;
  vFps: number;
  tS: number;
  /** bullet below bore line (positive = below) */
  dropIn: number;
  /** per sight id: bullet relative to that sight's line, + = bullet above/right */
  vs: Record<string, Pt>;
  /** per sight id: the sight line height relative to the reference optic line */
  lineVsRef: Record<string, number>;
  /** bullet height relative to the reference line */
  bulletVsRef: number;
  /** bore axis relative to the reference line */
  boreVsRef: number;
}

export function primarySight(p: Profile): Sight | undefined {
  return p.sights.find((s) => s.kind === 'optic' && s.isPrimary) ?? p.sights.find((s) => s.kind === 'optic') ?? p.sights[0];
}

export function trajectory(sights: Sight[], b: BallisticInput, zeroIn: number, distancesIn: number[], refId?: string): TrajRow[] {
  const all = [zeroIn, ...distancesIn];
  const samples = dropsBelowBore(b, all);
  const dropZ = samples[0]!.yIn;
  const ref = sights.find((s) => s.id === refId) ?? sights[0];
  return samples.slice(1).map((s) => {
    const vs: Record<string, Pt> = {};
    for (const sg of sights) vs[sg.id] = bulletVsSight(sg, s.xIn, zeroIn, dropZ, s.yIn);
    const refLine = ref ? markOnTarget(ref, s.xIn, zeroIn, dropZ).y : 0;
    const lineVsRef: Record<string, number> = {};
    for (const sg of sights) lineVsRef[sg.id] = markOnTarget(sg, s.xIn, zeroIn, dropZ).y - refLine;
    return { xIn: s.xIn, vFps: s.vFps, tS: s.tS, dropIn: s.yIn, vs, lineVsRef, bulletVsRef: -s.yIn - refLine, boreVsRef: -refLine };
  });
}

/** Distances where the bullet crosses the reference line (sign changes), linear interpolation. */
export function zeroCrossings(rows: { xIn: number; bulletVsRef: number }[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1]!, b = rows[i]!;
    if (a.bulletVsRef === 0) out.push(a.xIn);
    else if (a.bulletVsRef * b.bulletVsRef < 0) out.push(a.xIn + ((0 - a.bulletVsRef) * (b.xIn - a.xIn)) / (b.bulletVsRef - a.bulletVsRef));
  }
  return out;
}
