import type { Sight } from '../data/types';
import type { Pt } from '../data/types';

/**
 * Bore frame, viewed from behind the gun: +x right, +y up, origin on the bore axis.
 * Every optic, and every laser in convergent mode, is aimed so its line passes through the
 * bullet's impact point at the zero distance Z, i.e. (0, -dropZ). A parallel laser stays at
 * its mounting offset at every distance.
 */
export function sightLineAt(sight: Pick<Sight, 'kind' | 'offsetUpIn' | 'offsetRightIn' | 'laserMode'>, xIn: number, zeroIn: number, dropZIn: number): Pt {
  const parallel = sight.kind === 'laser' && sight.laserMode === 'parallel';
  if (parallel) return { x: sight.offsetRightIn, y: sight.offsetUpIn };
  const f = xIn / zeroIn;
  return { x: sight.offsetRightIn * (1 - f), y: sight.offsetUpIn * (1 - f) - dropZIn * f };
}

/** Where a sight's mark goes on a bore-sight target at distance D, relative to the bore-laser dot. */
export const markOnTarget = sightLineAt;

/** Bullet position relative to a sight's line at distance x (inches; + = bullet above/right of the dot). */
export function bulletVsSight(sight: Parameters<typeof sightLineAt>[0], xIn: number, zeroIn: number, dropZIn: number, dropXIn: number): Pt {
  const s = sightLineAt(sight, xIn, zeroIn, dropZIn);
  return { x: -s.x, y: -dropXIn - s.y };
}
