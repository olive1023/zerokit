import { offsetToUnits, type AngleUnit } from './angles';
import type { Axis, CwElevation, CwWindage, Pt } from '../data/types';

export interface AxisCorrection {
  axis: 'elevation' | 'windage';
  direction: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'NONE';
  offsetIn: number;
  angle: number;
  angleUnit: AngleUnit;
  turn?: 'CW' | 'CCW';
  clicksExact?: number;
  clicksRounded?: number;
  turns?: number;
  turnsEighths?: number;
  kind: 'clicks' | 'setScrew' | 'setScrewUncalibrated' | 'fixed';
}

const FRACTIONS = ['0', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8'];
export function eighthsText(eighths: number): string {
  const whole = Math.floor(eighths / 8);
  const rem = eighths % 8;
  if (rem === 0) return `${whole}`;
  return whole > 0 ? `${whole} ${FRACTIONS[rem]}` : FRACTIONS[rem]!;
}

function axisCorr<D extends string>(
  axisName: 'elevation' | 'windage',
  needIn: number,
  distIn: number,
  axis: Axis<D>,
  posWord: 'UP' | 'RIGHT',
  negWord: 'DOWN' | 'LEFT',
  posData: D,
): AxisCorrection {
  const direction = Math.abs(needIn) < 1e-9 ? 'NONE' : needIn > 0 ? posWord : negWord;
  const unit: AngleUnit = axis.kind === 'none' ? 'MOA' : axis.unit;
  const angle = Math.abs(offsetToUnits(needIn, distIn, unit));
  const base = { axis: axisName, direction, offsetIn: Math.abs(needIn), angle, angleUnit: unit } as const;
  if (axis.kind === 'none') return { ...base, kind: 'fixed' };
  const wantPos = needIn > 0;
  const cwIsPos = axis.cwMoves === posData;
  const turn: 'CW' | 'CCW' = wantPos === cwIsPos ? 'CW' : 'CCW';
  if (axis.kind === 'clicks') {
    const exact = angle / axis.clickValue;
    return { ...base, kind: 'clicks', turn, clicksExact: exact, clicksRounded: Math.round(exact) };
  }
  if (axis.perFullTurn && axis.perFullTurn > 0) {
    const turns = angle / axis.perFullTurn;
    return { ...base, kind: 'setScrew', turn, turns, turnsEighths: Math.round(turns * 8) };
  }
  return { ...base, kind: 'setScrewUncalibrated', turn };
}

/** Needed move = poa - mpi (target inches, +x right, +y up). */
export function correction(
  mpi: Pt,
  poa: Pt,
  distIn: number,
  sight: { elevation: Axis<CwElevation>; windage: Axis<CwWindage> },
): { elevation: AxisCorrection; windage: AxisCorrection } {
  return {
    elevation: axisCorr('elevation', poa.y - mpi.y, distIn, sight.elevation, 'UP', 'DOWN', 'up' as CwElevation),
    windage: axisCorr('windage', poa.x - mpi.x, distIn, sight.windage, 'RIGHT', 'LEFT', 'right' as CwWindage),
  };
}

export function describeCorrection(c: AxisCorrection, fmtOffset: (v: number) => string, distText: string): string {
  if (c.direction === 'NONE' || (c.kind === 'clicks' && c.clicksRounded === 0)) return `${c.axis === 'elevation' ? 'Elevation' : 'Windage'}: no change`;
  const amt = `${c.angle.toFixed(2)} ${c.angleUnit}`;
  switch (c.kind) {
    case 'clicks':
      return `${c.clicksRounded} clicks ${c.direction} (${c.turn}) — exact ${c.clicksExact!.toFixed(2)}, ${amt}`;
    case 'setScrew':
      return `about ${eighthsText(c.turnsEighths!)} turn ${c.direction} (${c.turn}) — ${c.turns!.toFixed(3)} turns, ${amt}`;
    case 'setScrewUncalibrated':
      return `move the dot ${fmtOffset(c.offsetIn)} ${c.direction} at ${distText} (${c.turn}), ${amt}`;
    case 'fixed':
      return `${c.direction} ${fmtOffset(c.offsetIn)} needed but this sight is not adjustable on this axis`;
  }
}

/** One full turn moved the dot movedIn at distIn → per-full-turn value in the unit. */
export function calibrateSetScrew(movedIn: number, distIn: number, turns: number, unit: AngleUnit): number {
  return Math.abs(offsetToUnits(movedIn, distIn, unit)) / turns;
}
