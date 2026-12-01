export type UnitSystem = 'imperial' | 'metric';
export const MM_PER_IN = 25.4;
export const IN_PER_FT = 12;
export const IN_PER_YD = 36;
export const IN_PER_M = 1000 / 25.4;
export const FPS_PER_MPS = 1 / 0.3048;

export const inToMm = (v: number) => v * MM_PER_IN;
export const mmToIn = (v: number) => v / MM_PER_IN;
export const inToFt = (v: number) => v / IN_PER_FT;
export const ftToIn = (v: number) => v * IN_PER_FT;
export const inToYd = (v: number) => v / IN_PER_YD;
export const ydToIn = (v: number) => v * IN_PER_YD;
export const inToM = (v: number) => v / IN_PER_M;
export const mToIn = (v: number) => v * IN_PER_M;
export const fpsToMps = (v: number) => v * 0.3048;
export const mpsToFps = (v: number) => v / 0.3048;

function trim(n: number, digits: number): string {
  const s = n.toFixed(digits);
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

/** Display a stored distance (inches). Imperial: ft below 50 yd unless preferYd. */
export function formatDistance(valueIn: number, system: UnitSystem, preferYd = false): string {
  if (system === 'metric') return `${trim(inToM(valueIn), 2)} m`;
  if (preferYd) return `${trim(inToYd(valueIn), 1)} yd`;
  return `${trim(inToFt(valueIn), 1)} ft`;
}

/** Display a small offset (inches). */
export function formatOffset(valueIn: number, system: UnitSystem, digits = 2): string {
  if (system === 'metric') return `${trim(inToMm(valueIn) / 10, digits)} cm`;
  return `${valueIn.toFixed(digits)} in`;
}

export function formatVelocity(fps: number, system: UnitSystem): string {
  return system === 'metric' ? `${Math.round(fpsToMps(fps))} m/s` : `${Math.round(fps)} fps`;
}

/** Input field helpers: what number to show for a stored inch value, and how to parse back. */
export const distanceField = {
  unit: (s: UnitSystem) => (s === 'metric' ? 'm' : 'ft'),
  toDisplay: (vIn: number, s: UnitSystem) => (s === 'metric' ? inToM(vIn) : inToFt(vIn)),
  fromDisplay: (v: number, s: UnitSystem) => (s === 'metric' ? mToIn(v) : ftToIn(v)),
};
export const offsetField = {
  unit: (s: UnitSystem) => (s === 'metric' ? 'mm' : 'in'),
  toDisplay: (vIn: number, s: UnitSystem) => (s === 'metric' ? inToMm(vIn) : vIn),
  fromDisplay: (v: number, s: UnitSystem) => (s === 'metric' ? mmToIn(v) : v),
};
export const velocityField = {
  unit: (s: UnitSystem) => (s === 'metric' ? 'm/s' : 'fps'),
  toDisplay: (fps: number, s: UnitSystem) => (s === 'metric' ? fpsToMps(fps) : fps),
  fromDisplay: (v: number, s: UnitSystem) => (s === 'metric' ? mpsToFps(v) : v),
};
