import { describe, expect, it, vi } from 'vitest';
import { buildTargetLayout, buildTargetPages, fiducials, PAGE, type Prim } from './layout';
import { marksAt, trajectory, zeroCrossings } from '../core/profileCalc';
import { starterProfiles, AMMO_PRESETS } from '../data/defaults';
import type { Sight } from '../data/types';
import { cardLayout } from './dopeCard';

const geo = { muzzleVelocityFps: 1200, bcG1: null, gravity: false };
const p365 = starterProfiles()[0]!, ar = starterProfiles()[1]!;
const inside = (pr: Prim, w: number, h: number) => {
  const pts = pr.t === 'line' ? [[pr.x1, pr.y1], [pr.x2, pr.y2]] : pr.t === 'circle' ? [[pr.cx - pr.r, pr.cy - pr.r], [pr.cx + pr.r, pr.cy + pr.r]] : pr.t === 'rect' ? [[pr.x, pr.y], [pr.x + pr.w, pr.y + pr.h]] : pr.t === 'poly' ? pr.pts.map((q) => [q.x, q.y]) : [[pr.x, pr.y]];
  return pts.every(([x, y]) => x! >= 0 && y! >= 0 && x! <= w && y! <= h);
};
const params = (sights: Sight[], D: number, Z: number, size: 'letter' | 'a4', mode: 'single' | 'multi' | 'dryfire') => ({
  size, mode, header: ['h1', 'h2', 'h3'], footerId: 'id', marks: marksAt(sights, geo, D, Z), distanceLabel: 'x', fmtOffset: (v: number) => v.toFixed(2),
  multi: [360, 540, 900, 1800].map((z) => ({ label: `Paper at ${D} · zeroes at ${z}`, marks: marksAt(sights, geo, D, z) })),
  banner: 'PAPER AT X FROM MUZZLE',
});

describe('target layout', () => {
  it('fiducials are exact', () => {
    expect(fiducials('letter')).toEqual([{ x: 0.6, y: 0.6 }, { x: 7.9, y: 0.6 }, { x: 7.9, y: 10.4 }, { x: 0.6, y: 10.4 }]);
    const a4 = fiducials('a4');
    expect(a4[2]!.x - a4[0]!.x).toBeCloseTo(7.0677, 3); expect(a4[2]!.y - a4[0]!.y).toBeCloseTo(10.4929, 3);
  });
  it('everything stays on the page for both starter profiles, every mode and size', () => {
    for (const size of ['letter', 'a4'] as const) for (const mode of ['single', 'multi', 'dryfire'] as const) for (const pr of [p365, ar]) {
      for (const l of buildTargetPages(params(pr.sights, pr.setup.boreSightDistanceIn, pr.setup.zeroDistanceIn, size, mode))) {
        expect(l.prims.every((q) => inside(q, PAGE[size].w, PAGE[size].h))).toBe(true);
        expect(l.warnings).toEqual([]);
      }
    }
  });
  it('4-in-1: one paper distance, four zeros; P365 fits on one page, AR splits to two', () => {
    const pp = buildTargetPages(params(p365.sights, 36, 360, 'letter', 'multi'));
    expect(pp).toHaveLength(1);
    const ap = buildTargetPages(params(ar.sights, 360, 1800, 'letter', 'multi'));
    expect(ap).toHaveLength(2);
    const labels = pp[0]!.prims.filter((q) => q.t === 'text').map((q) => (q as { text: string }).text);
    expect(labels.filter((t) => t.startsWith('Paper at 36 · zeroes at'))).toHaveLength(4);
  });
  it('P365 mark spacing in pure geometry', () => {
    const l = buildTargetLayout(params(p365.sights, 36, 360, 'letter', 'single'));
    const [bore, optic, laser] = l.markCenters;
    expect(bore!.y - optic!.y).toBeCloseTo(0.72, 6);
    expect(laser!.y - bore!.y).toBeCloseTo(0.99, 6);
    const par = buildTargetLayout(params(p365.sights.map((s) => (s.kind === 'laser' ? { ...s, laserMode: 'parallel' as const } : s)), 36, 360, 'letter', 'single'));
    expect(par.markCenters[2]!.y - par.markCenters[0]!.y).toBeCloseTo(1.1, 6);
  });
  it('AR marks', () => {
    const l = buildTargetLayout(params(ar.sights, 360, 1800, 'letter', 'single'));
    const [bore, optic, laser] = l.markCenters;
    expect(bore!.y - optic!.y).toBeCloseTo(2.328, 6);
    expect(bore!.y - laser!.y).toBeCloseTo(0.96, 6);
    expect(laser!.x - bore!.x).toBeCloseTo(1.2, 6);
  });
  it('2 optics + 2 lasers -> 5 labeled marks', () => {
    const extra = [...p365.sights, { ...p365.sights[0]!, id: 'o2', name: 'Backup dot', isPrimary: false, offsetUpIn: 1.3 }, { ...p365.sights[1]!, id: 'l2', name: 'IR', offsetRightIn: 0.5 }];
    const l = buildTargetLayout(params(extra, 36, 360, 'letter', 'single'));
    expect(l.markCenters).toHaveLength(5);
    const labels = l.prims.filter((q) => q.t === 'text').map((q) => (q as { text: string }).text);
    for (const n of ['BORE LASER', 'OSIGHT', 'TLR-8 SUB LASER', 'BACKUP DOT', 'IR']) expect(labels).toContain(n);
  });
  it('wallet card fits 3.5 x 2', () => {
    const c = cardLayout({ title: 't', sub: 's', sightNames: ['a', 'b'], rows: Array.from({ length: 7 }, () => ({ dist: '3 yd', holds: ['hold 0.5 in HIGH', 'dead on'] })), date: 'd' });
    expect(c.prims.every((q) => inside(q, 3.5, 2))).toBe(true);
  });
});

describe('jsPDF output', () => {
  it('is created in inches with the right format', async () => {
    const calls: unknown[] = [];
    vi.resetModules();
    vi.doMock('jspdf', () => ({ jsPDF: class { constructor(o: unknown) { calls.push(o); } viewerPreferences() {} addPage() {} setDrawColor() {} setLineWidth() {} line() {} setFillColor() {} circle() {} rect() {} lines() {} setTextColor() {} setFont() {} setFontSize() {} text() {} } }));
    const { layoutsToPdf } = await import('./renderPdf');
    layoutsToPdf([buildTargetLayout(params(p365.sights, 36, 360, 'a4', 'single'))], 'a4');
    expect(calls[0]).toEqual({ orientation: 'portrait', unit: 'in', format: 'a4' });
    vi.doUnmock('jspdf');
  });
});

describe('trajectory', () => {
  const ammo = AMMO_PRESETS[1]!;
  it('pure geometry known answers', () => {
    const rows = trajectory(p365.sights, geo, 360, [108, 360, 1800], p365.sights[0]!.id);
    const [o, l] = p365.sights;
    expect(rows[0]!.vs[o!.id]!.y).toBeCloseTo(-0.56, 6);
    expect(rows[2]!.vs[o!.id]!.y).toBeCloseTo(3.2, 6);
    expect(rows[0]!.vs[l!.id]!.y).toBeCloseTo(0.77, 6);
    expect(rows[1]!.vs[l!.id]!.y).toBeCloseTo(0, 6);
  });
  it('with drag, bullet on the dot at zero', () => {
    const rows = trajectory(p365.sights, ammo, 360, [360], p365.sights[0]!.id);
    expect(Math.abs(rows[0]!.bulletVsRef)).toBeLessThan(0.001);
  });
  it('zero crossing finder', () => {
    const rows = [0, 60, 120, 180, 240].map((x) => ({ xIn: x, bulletVsRef: (x - 120) / 100 }));
    expect(zeroCrossings(rows)[0]).toBeCloseTo(120, 1);
  });
});
