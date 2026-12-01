export type AngleUnit = 'MOA' | 'MIL';
export const MOA_RAD = Math.PI / 10800;
export const MIL_RAD = 0.001;

export const radPer = (u: AngleUnit) => (u === 'MOA' ? MOA_RAD : MIL_RAD);
export const linearFromAngle = (angleRad: number, distIn: number) => distIn * Math.tan(angleRad);
export const angleFromLinear = (offsetIn: number, distIn: number) => Math.atan(offsetIn / distIn);
export const toUnits = (angleRad: number, u: AngleUnit) => angleRad / radPer(u);
export const fromUnits = (value: number, u: AngleUnit) => value * radPer(u);

/** Offset (inches) at distance expressed in the given angular unit. */
export const offsetToUnits = (offsetIn: number, distIn: number, u: AngleUnit) =>
  toUnits(angleFromLinear(offsetIn, distIn), u);

export function clicksFor(offsetIn: number, distIn: number, unit: AngleUnit, clickValue: number) {
  const exact = Math.abs(offsetToUnits(offsetIn, distIn, unit)) / clickValue;
  return { exact, rounded: Math.round(exact) };
}
