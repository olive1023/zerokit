import { describe, expect, it } from 'vitest';
import { clicksFor, linearFromAngle, MIL_RAD, MOA_RAD } from './angles';
import { dropBelowBore, dropsBelowBore, simulate } from './ballistics';
import { markOnTarget, bulletVsSight } from './sightGeom';
import { correction, calibrateSetScrew } from './corrections';
import { groupStats } from './group';
import { applyH, computeHomography, invertH, type H } from './homography';
import { addDays, dueStatus, torqueDue } from './reminders';
import { formatDistance, inToMm, mmToIn } from './units';
import type { Sight } from '../data/types';

const vac = (v: number) => ({ muzzleVelocityFps: v, bcG1: null, gravity: true });
const geo = { muzzleVelocityFps: 1200, bcG1: null, gravity: false };

describe('angles', () => {
  it('true MOA and MIL', () => {
    expect(linearFromAngle(MOA_RAD, 3600)).toBeCloseTo(1.0472, 4);
    expect(linearFromAngle(MOA_RAD, 360)).toBeCloseTo(0.10472, 5);
    expect(linearFromAngle(MIL_RAD, 360)).toBeCloseTo(0.36, 6);
  });
  it('clicks', () => {
    const a = clicksFor(1.5, 360, 'MOA', 1);
    expect(a.exact).toBeCloseTo(14.32, 2); expect(a.rounded).toBe(14);
    const b = clicksFor(1.5, 360, 'MIL', 0.1);
    expect(b.exact).toBeCloseTo(41.67, 2); expect(b.rounded).toBe(42);
  });
});

describe('ballistics', () => {
  it('gravity only matches 1/2 g t^2', () => {
    expect(dropBelowBore(vac(1200), 360)).toBeCloseTo(0.1207, 3);
    expect(dropBelowBore(vac(1200), 1800)).toBeCloseTo(3.0163, 3);
    expect(dropBelowBore(vac(3100), 1800)).toBeCloseTo(0.452, 3);
  });
  it('pure geometry has no drop', () => {
    expect(Math.abs(dropBelowBore(geo, 1800))).toBe(0);
  });
  it('drag increases drop and slows the bullet', () => {
    const d = [360, 900, 1800];
    const withDrag = dropsBelowBore({ muzzleVelocityFps: 1200, bcG1: 0.15, gravity: true }, d);
    const noDrag = dropsBelowBore(vac(1200), d);
    withDrag.forEach((s, i) => expect(s.yIn).toBeGreaterThan(noDrag[i]!.yIn));
    expect(withDrag[0]!.vFps).toBeGreaterThan(withDrag[1]!.vFps);
    expect(withDrag[1]!.vFps).toBeGreaterThan(withDrag[2]!.vFps);
    expect(withDrag[2]!.vFps).toBeGreaterThan(1000);
    expect(withDrag[2]!.vFps).toBeLessThan(1200);
  });
  it('returns samples in the requested order', () => {
    const s = simulate(vac(1200), 0, [1800, 360]);
    expect(s[0]!.xIn).toBeCloseTo(1800); expect(s[1]!.xIn).toBeCloseTo(360);
  });
});

const optic: Sight = { id: 'o', kind: 'optic', name: 'Dot', offsetUpIn: 0.8, offsetRightIn: 0, elevation: { kind: 'clicks', unit: 'MOA', clickValue: 1, cwMoves: 'up' }, windage: { kind: 'clicks', unit: 'MOA', clickValue: 1, cwMoves: 'right' }, power: { type: 'none' } };
const laser: Sight = { ...optic, id: 'l', kind: 'laser', name: 'Laser', offsetUpIn: -1.1, laserMode: 'convergent', windage: { kind: 'clicks', unit: 'MOA', clickValue: 1, cwMoves: 'left' } };

describe('sight geometry', () => {
  it('pure geometry marks (P365-like)', () => {
    expect(markOnTarget(optic, 36, 360, 0).y).toBeCloseTo(0.72, 4);
    expect(markOnTarget(laser, 36, 360, 0).y).toBeCloseTo(-0.99, 4);
    expect(markOnTarget({ ...laser, laserMode: 'parallel' }, 36, 360, 0).y).toBeCloseTo(-1.1, 4);
  });
  it('gravity-only marks', () => {
    const dz = dropBelowBore(vac(1200), 360);
    expect(markOnTarget(optic, 36, 360, dz).y).toBeCloseTo(0.70793, 4);
    expect(markOnTarget(laser, 36, 360, dz).y).toBeCloseTo(-1.00207, 4);
    const atZ = markOnTarget(optic, 360, 360, dz);
    expect(atZ.y).toBeCloseTo(-dz, 9); expect(atZ.x).toBeCloseTo(0, 9);
  });
  it('AR-like offsets incl. horizontal', () => {
    const o = { ...optic, offsetUpIn: 2.91 };
    const l = { ...laser, offsetUpIn: 1.2, offsetRightIn: 1.5 };
    expect(markOnTarget(o, 360, 1800, 0).y).toBeCloseTo(2.328, 4);
    const m = markOnTarget(l, 360, 1800, 0);
    expect(m.y).toBeCloseTo(0.96, 4); expect(m.x).toBeCloseTo(1.2, 4);
  });
  it('bullet vs sight in pure geometry', () => {
    expect(bulletVsSight(optic, 108, 360, 0, 0).y).toBeCloseTo(-0.56, 4);
    expect(bulletVsSight(optic, 1800, 360, 0, 0).y).toBeCloseTo(3.2, 4);
    expect(bulletVsSight(laser, 108, 360, 0, 0).y).toBeCloseTo(0.77, 4);
    expect(bulletVsSight(laser, 360, 360, 0, 0).y).toBeCloseTo(0, 6);
  });
});

describe('corrections', () => {
  it('clicks with direction data', () => {
    const c = correction({ x: -0.6, y: -1.5 }, { x: 0, y: 0 }, 360, optic);
    expect(c.elevation.direction).toBe('UP'); expect(c.elevation.clicksRounded).toBe(14); expect(c.elevation.turn).toBe('CW');
    expect(c.elevation.clicksExact).toBeCloseTo(14.32, 2);
    expect(c.windage.direction).toBe('RIGHT'); expect(c.windage.clicksRounded).toBe(6); expect(c.windage.turn).toBe('CW');
    const cl = correction({ x: -0.6, y: -1.5 }, { x: 0, y: 0 }, 360, laser);
    expect(cl.windage.turn).toBe('CCW');
  });
  it('set screws', () => {
    const cal = correction({ x: 0, y: -1.5 }, { x: 0, y: 0 }, 360, { elevation: { kind: 'setScrew', unit: 'MOA', perFullTurn: 20, cwMoves: 'up' }, windage: { kind: 'none' } });
    expect(cal.elevation.turns).toBeCloseTo(0.716, 3); expect(cal.elevation.turnsEighths).toBe(6);
    const un = correction({ x: 0, y: -1.5 }, { x: 0, y: 0 }, 360, { elevation: { kind: 'setScrew', unit: 'MOA', perFullTurn: null, cwMoves: 'down' }, windage: { kind: 'none' } });
    expect(un.elevation.kind).toBe('setScrewUncalibrated'); expect(un.elevation.offsetIn).toBeCloseTo(1.5); expect(un.elevation.turn).toBe('CCW');
    expect(calibrateSetScrew(2.0944, 360, 1, 'MOA')).toBeCloseTo(20, 2);
  });
  it('MIL optic with reversed directions', () => {
    const c = correction({ x: 0.36, y: 0.36 }, { x: 0, y: 0 }, 360, { elevation: { kind: 'clicks', unit: 'MIL', clickValue: 0.1, cwMoves: 'down' }, windage: { kind: 'clicks', unit: 'MIL', clickValue: 0.1, cwMoves: 'left' } });
    expect(c.elevation.direction).toBe('DOWN'); expect(c.elevation.turn).toBe('CW'); expect(c.elevation.clicksRounded).toBe(10);
    expect(c.windage.direction).toBe('LEFT'); expect(c.windage.turn).toBe('CW');
  });
});

describe('group', () => {
  it('square group and flier exclusion', () => {
    const sq = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }];
    const g = groupStats(sq)!;
    expect(g.mpi.x).toBeCloseTo(0.5); expect(g.mpi.y).toBeCloseTo(0.5);
    expect(g.extremeSpreadIn).toBeCloseTo(1.4142, 4); expect(g.meanRadiusIn).toBeCloseTo(0.7071, 4);
    const g2 = groupStats([...sq, { x: 5, y: 5 }], [4])!;
    expect(g2.mpi).toEqual(g.mpi); expect(g2.extremeSpreadIn).toBeCloseTo(g.extremeSpreadIn);
  });
});

describe('homography', () => {
  const sq = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
  it('identity and scale/translate', () => {
    const I = computeHomography(sq, sq);
    expect(applyH(I, { x: 0.3, y: 0.7 }).x).toBeCloseTo(0.3, 9);
    const S = computeHomography(sq, sq.map((p) => ({ x: p.x * 7.3 + 0.6, y: p.y * 9.8 + 0.6 })));
    const q = applyH(S, { x: 0.5, y: 0.5 });
    expect(q.x).toBeCloseTo(4.25, 9); expect(q.y).toBeCloseTo(5.5, 9);
  });
  it('perspective round trip', () => {
    const Ht: H = [1.1, 0.05, 30, -0.04, 0.95, 12, 0.0004, -0.0002, 1];
    const img = [{ x: 100, y: 120 }, { x: 2300, y: 90 }, { x: 2400, y: 3100 }, { x: 60, y: 3000 }];
    const dst = img.map((p) => applyH(Ht, p));
    const Hs = computeHomography(img, dst);
    const Hi = invertH(Hs);
    for (let i = 0; i < 100; i++) {
      const p = { x: 50 + ((i * 97) % 2400), y: 80 + ((i * 131) % 3000) };
      const a = applyH(Ht, p), b = applyH(Hs, p);
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(1e-6);
      const back = applyH(Hi, b);
      expect(Math.hypot(back.x - p.x, back.y - p.y)).toBeLessThan(1e-6);
    }
  });
  it('collinear points throw', () => {
    expect(() => computeHomography([{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }, { x: 0, y: 1 }], sq)).toThrow();
  });
});

describe('reminders', () => {
  it('battery dates', () => {
    expect(addDays('2025-12-01', 365)).toBe('2026-12-01');
    expect(dueStatus('2026-12-01', '2026-11-30', 30)).toEqual({ level: 'warn', days: 1 });
    expect(dueStatus(addDays('2025-11-01', 365), '2026-11-30', 30)).toEqual({ level: 'overdue', days: 29 });
    expect(dueStatus(addDays('2026-11-01', 30), '2026-11-30', 3).level).toBe('warn');
  });
  it('torque by rounds', () => {
    expect(torqueDue(1520, 1000, 500)).toBe(true);
    expect(torqueDue(1400, 1000, 500)).toBe(false);
  });
});

describe('units', () => {
  it('round trips and display', () => {
    expect(mmToIn(inToMm(1.2345))).toBeCloseTo(1.2345, 12);
    expect(formatDistance(360, 'imperial')).toBe('30 ft');
    expect(formatDistance(360, 'metric')).toBe('9.14 m');
  });
});

describe('trajectory follows the chosen zero', () => {
  it('bullet meets every sight at the zero distance, for any zero', async () => {
    const { starterProfiles, AMMO_PRESETS } = await import('../data/defaults');
    const { trajectory, ballisticOf } = await import('./profileCalc');
    for (const pr of starterProfiles()) {
      const b = ballisticOf(AMMO_PRESETS.find((a) => a.name === pr.ammoName) ?? AMMO_PRESETS[0]!);
      const at10 = trajectory(pr.sights, b, 360, [360, 900, 1800]);
      const at25 = trajectory(pr.sights, b, 900, [360, 900, 1800]);
      for (const s of pr.sights.filter((q) => q.kind === 'optic' || q.laserMode === 'convergent')) {
        expect(Math.abs(at10[0]!.vs[s.id]!.y)).toBeLessThan(0.01);
        expect(Math.abs(at25[1]!.vs[s.id]!.y)).toBeLessThan(0.01);
        expect(Math.abs(at10[2]!.vs[s.id]!.y - at25[2]!.vs[s.id]!.y)).toBeGreaterThan(0.1);
      }
    }
  });
});
