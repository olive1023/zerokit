import type { Prim, Layout } from './layout';

export interface DopeRow { dist: string; holds: string[] }
export interface DopeCard { title: string; sub: string; sightNames: string[]; rows: DopeRow[]; date: string }

/** 3.5 x 2 in card primitives at origin. */
export function cardPrims(c: DopeCard, ox = 0, oy = 0): Prim[] {
  const p: Prim[] = [];
  const W = 3.5, H = 2;
  const r = 0.125;
  // rounded border via lines + quarter-ish corners (approximated with short diagonals)
  p.push({ t: 'line', x1: ox + r, y1: oy + 0.02, x2: ox + W - r, y2: oy + 0.02, w: 0.012 });
  p.push({ t: 'line', x1: ox + r, y1: oy + H - 0.02, x2: ox + W - r, y2: oy + H - 0.02, w: 0.012 });
  p.push({ t: 'line', x1: ox + 0.02, y1: oy + r, x2: ox + 0.02, y2: oy + H - r, w: 0.012 });
  p.push({ t: 'line', x1: ox + W - 0.02, y1: oy + r, x2: ox + W - 0.02, y2: oy + H - r, w: 0.012 });
  for (const [cx, cy, sx, sy] of [[r, r, -1, -1], [W - r, r, 1, -1], [W - r, H - r, 1, 1], [r, H - r, -1, 1]] as const) {
    const pts = Array.from({ length: 5 }, (_, i) => { const a = (Math.PI / 2) * (i / 4); return { x: ox + cx + sx * (r - 0.02) * Math.sin(a), y: oy + cy + sy * (r - 0.02) * Math.cos(a) }; });
    for (let i = 1; i < pts.length; i++) p.push({ t: 'line', x1: pts[i - 1]!.x, y1: pts[i - 1]!.y, x2: pts[i]!.x, y2: pts[i]!.y, w: 0.012 });
  }
  p.push({ t: 'text', x: ox + 0.15, y: oy + 0.17, text: c.title.slice(0, 48), size: 7.5, bold: true });
  p.push({ t: 'text', x: ox + 0.15, y: oy + 0.31, text: c.sub.slice(0, 70), size: 6 });
  const names = c.sightNames.slice(0, 2);
  const colX = [0.15, 0.85, 2.15];
  const y0 = oy + 0.47;
  p.push({ t: 'text', x: ox + colX[0]!, y: y0, text: 'DIST', size: 6, bold: true });
  names.forEach((n, i) => p.push({ t: 'text', x: ox + colX[i + 1]!, y: y0, text: `HOLD: ${n.toUpperCase()}`.slice(0, 22), size: 6, bold: true }));
  p.push({ t: 'line', x1: ox + 0.12, y1: y0 + 0.07, x2: ox + W - 0.12, y2: y0 + 0.07, w: 0.006 });
  c.rows.slice(0, 7).forEach((row, i) => {
    const y = y0 + 0.2 + i * 0.17;
    p.push({ t: 'text', x: ox + colX[0]!, y, text: row.dist, size: 6.5, bold: true });
    row.holds.slice(0, 2).forEach((h, j) => p.push({ t: 'text', x: ox + colX[j + 1]!, y, text: h, size: 6.5 }));
  });
  p.push({ t: 'text', x: ox + W - 0.15, y: oy + H - 0.1, text: c.date, size: 5.5, align: 'right', color: '#444' });
  return p;
}

export const cardLayout = (c: DopeCard): Layout => ({ pageWIn: 3.5, pageHIn: 2, prims: cardPrims(c), warnings: [], markCenters: [] });

/** Letter sheet with 8 cards (2 x 4) and cut marks. */
export function cardSheetLayout(c: DopeCard): Layout {
  const p: Prim[] = [];
  const x0 = (8.5 - 7) / 2, y0 = (11 - 8) / 2;
  for (let r = 0; r < 4; r++) for (let k = 0; k < 2; k++) p.push(...cardPrims(c, x0 + k * 3.5, y0 + r * 2));
  const xs = [x0, x0 + 3.5, x0 + 7], ys = [y0, y0 + 2, y0 + 4, y0 + 6, y0 + 8];
  for (const x of xs) { p.push({ t: 'line', x1: x, y1: y0 - 0.45, x2: x, y2: y0 - 0.15, w: 0.006 }); p.push({ t: 'line', x1: x, y1: y0 + 8.15, x2: x, y2: y0 + 8.45, w: 0.006 }); }
  for (const y of ys) { p.push({ t: 'line', x1: x0 - 0.45, y1: y, x2: x0 - 0.15, y2: y, w: 0.006 }); p.push({ t: 'line', x1: x0 + 7.15, y1: y, x2: x0 + 7.45, y2: y, w: 0.006 }); }
  p.push({ t: 'text', x: 4.25, y: 10.6, text: 'Cut on the marks. Print at Actual size / 100%.', size: 7, align: 'center' });
  return { pageWIn: 8.5, pageHIn: 11, prims: p, warnings: [], markCenters: [] };
}
