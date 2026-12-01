import { cdG1 } from './g1';

/** Ballistic inputs, all imperial. bcG1 null = no drag; gravity false = pure geometry. */
export interface BallisticInput {
  muzzleVelocityFps: number;
  bcG1: number | null;
  gravity: boolean;
}

export const G_FTPS2 = 32.174;
/** ICAO standard sea-level air density (lb/ft^3) and speed of sound (ft/s). */
export const RHO_STD = 0.076474;
export const SPEED_OF_SOUND_FPS = 1116.45;
const DT = 0.0001;

export interface Sample {
  xIn: number;
  yIn: number;
  tS: number;
  vFps: number;
}

/** Drag deceleration (ft/s^2) for speed v. a = rho * v^2 * Cd(M) * pi / (1152 * BC). */
export function dragDecel(vFps: number, bc: number): number {
  return (RHO_STD * vFps * vFps * cdG1(vFps / SPEED_OF_SOUND_FPS) * Math.PI) / (1152 * bc);
}

/**
 * Point-mass trajectory in a vertical plane, RK4, fixed dt = 0.1 ms.
 * Origin at the muzzle on the bore axis, launch angle in radians above horizontal.
 * Returns one sample per requested distance (inches), interpolated linearly.
 */
export function simulate(b: BallisticInput, launchAngleRad: number, distancesIn: number[]): Sample[] {
  if (distancesIn.length === 0) return [];
  const targets = [...distancesIn].map((d, i) => ({ d: d / 12, i })).sort((a, b2) => a.d - b2.d);
  const out: Sample[] = new Array(distancesIn.length);
  const g = b.gravity ? G_FTPS2 : 0;
  const bc = b.gravity ? b.bcG1 : null;
  let x = 0, y = 0, t = 0;
  let vx = b.muzzleVelocityFps * Math.cos(launchAngleRad);
  let vy = b.muzzleVelocityFps * Math.sin(launchAngleRad);
  const acc = (avx: number, avy: number): [number, number] => {
    const v = Math.hypot(avx, avy);
    const k = bc ? dragDecel(v, bc) / v : 0;
    return [-k * avx, -k * avy - g];
  };
  let ti = 0;
  while (ti < targets.length && targets[ti]!.d <= 0) {
    out[targets[ti]!.i] = { xIn: 0, yIn: 0, tS: 0, vFps: b.muzzleVelocityFps };
    ti++;
  }
  let guard = 0;
  while (ti < targets.length) {
    if (++guard > 2_000_000 || vx <= 1) throw new Error('Trajectory did not reach the requested distance');
    const [a1x, a1y] = acc(vx, vy);
    const [a2x, a2y] = acc(vx + (a1x * DT) / 2, vy + (a1y * DT) / 2);
    const [a3x, a3y] = acc(vx + (a2x * DT) / 2, vy + (a2y * DT) / 2);
    const [a4x, a4y] = acc(vx + a3x * DT, vy + a3y * DT);
    const nvx = vx + (DT / 6) * (a1x + 2 * a2x + 2 * a3x + a4x);
    const nvy = vy + (DT / 6) * (a1y + 2 * a2y + 2 * a3y + a4y);
    const k1x = vx, k1y = vy;
    const k2x = vx + (a1x * DT) / 2, k2y = vy + (a1y * DT) / 2;
    const k3x = vx + (a2x * DT) / 2, k3y = vy + (a2y * DT) / 2;
    const k4x = vx + a3x * DT, k4y = vy + a3y * DT;
    const nx = x + (DT / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
    const ny = y + (DT / 6) * (k1y + 2 * k2y + 2 * k3y + k4y);
    const nt = t + DT;
    while (ti < targets.length && targets[ti]!.d <= nx) {
      const f = (targets[ti]!.d - x) / (nx - x);
      const lerp = (a: number, c: number) => a + (c - a) * f;
      out[targets[ti]!.i] = {
        xIn: targets[ti]!.d * 12,
        yIn: lerp(y, ny) * 12,
        tS: lerp(t, nt),
        vFps: lerp(Math.hypot(vx, vy), Math.hypot(nvx, nvy)),
      };
      ti++;
    }
    x = nx; y = ny; t = nt; vx = nvx; vy = nvy;
  }
  return out;
}

/**
 * How far the bullet is below the bore axis line at each distance (inches, positive = below).
 * Small-angle approximation: launched along the bore with gravity perpendicular; error < 0.1%
 * for bore angles under 1 degree, which covers any practical zero.
 */
export function dropsBelowBore(b: BallisticInput, distancesIn: number[]): Sample[] {
  return simulate(b, 0, distancesIn).map((s) => ({ ...s, yIn: -s.yIn }));
}

export function dropBelowBore(b: BallisticInput, xIn: number): number {
  return dropsBelowBore(b, [xIn])[0]!.yIn;
}
