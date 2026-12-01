import type { Pt } from '../data/types';

export interface GroupStats {
  n: number;
  mpi: Pt;
  extremeSpreadIn: number;
  esPair: [number, number] | null;
  meanRadiusIn: number;
  widthIn: number;
  heightIn: number;
}

/** Stats over shots whose index is not excluded. */
export function groupStats(shots: Pt[], excluded: number[] = []): GroupStats | null {
  const idx = shots.map((_, i) => i).filter((i) => !excluded.includes(i));
  if (idx.length === 0) return null;
  const pts = idx.map((i) => shots[i]!);
  const mpi = { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length };
  let es = 0;
  let esPair: [number, number] | null = null;
  for (let a = 0; a < idx.length; a++)
    for (let b = a + 1; b < idx.length; b++) {
      const d = Math.hypot(shots[idx[a]!]!.x - shots[idx[b]!]!.x, shots[idx[a]!]!.y - shots[idx[b]!]!.y);
      if (d > es) { es = d; esPair = [idx[a]!, idx[b]!]; }
    }
  const meanRadiusIn = pts.reduce((s, p) => s + Math.hypot(p.x - mpi.x, p.y - mpi.y), 0) / pts.length;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  return {
    n: pts.length, mpi, extremeSpreadIn: es, esPair, meanRadiusIn,
    widthIn: Math.max(...xs) - Math.min(...xs), heightIn: Math.max(...ys) - Math.min(...ys),
  };
}
