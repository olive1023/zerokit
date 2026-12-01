import type { Pt, Sight } from '../data/types';

export type PageSize = 'letter' | 'a4';
export const PAGE: Record<PageSize, { w: number; h: number; label: string }> = {
  letter: { w: 8.5, h: 11, label: 'LTR' },
  a4: { w: 210 / 25.4, h: 297 / 25.4, label: 'A4' },
};
export const FIDUCIAL_INSET = 0.6;
export const FIDUCIAL_R = 0.15;

export type Prim =
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; w: number; color?: string; dash?: number }
  | { t: 'circle'; cx: number; cy: number; r: number; w?: number; stroke?: string; fill?: string }
  | { t: 'rect'; x: number; y: number; w: number; h: number; lw?: number; stroke?: string; fill?: string }
  | { t: 'poly'; pts: Pt[]; lw: number; stroke?: string; fill?: string }
  | { t: 'text'; x: number; y: number; text: string; size: number; align?: 'left' | 'center' | 'right'; bold?: boolean; color?: string };

export interface Layout { pageWIn: number; pageHIn: number; prims: Prim[]; warnings: string[]; markCenters: { id: string; label: string; x: number; y: number }[] }

/** Fiducial centers A (top-left), B (top-right), C (bottom-right), D (bottom-left), page inches, y down. */
export function fiducials(size: PageSize): Pt[] {
  const { w, h } = PAGE[size];
  const i = FIDUCIAL_INSET;
  return [{ x: i, y: i }, { x: w - i, y: i }, { x: w - i, y: h - i }, { x: i, y: h - i }];
}

export interface MarkInput { sight: Sight; pos: Pt }

export interface TargetParams {
  size: PageSize;
  mode: 'single' | 'multi' | 'dryfire';
  header: string[];
  footerId: string;
  /** single/dryfire: marks at one distance */
  marks: MarkInput[];
  distanceLabel: string;
  /** Big line under the header, e.g. PAPER AT 3 FT FROM MUZZLE */
  banner?: string;
  /** Zero distance label for the single target */
  zeroLabel?: string;
  /** multi: four distance boxes */
  multi?: { label: string; marks: MarkInput[] }[];
  fmtOffset: (v: number) => string;
  checklistAtBottom?: string[];
  /** multi: boxes per row and rows per page */
  multiGrid?: [number, number];
}

const GRID = '#c4c4c4';
const AXIS = '#8a8a8a';
const RED = '#c8102e';

function crosshair(p: Prim[], x: number, y: number, arm: number, gap = 0.05, w = 0.01, color = '#000') {
  p.push({ t: 'line', x1: x - arm, y1: y, x2: x - gap, y2: y, w, color });
  p.push({ t: 'line', x1: x + gap, y1: y, x2: x + arm, y2: y, w, color });
  p.push({ t: 'line', x1: x, y1: y - arm, x2: x, y2: y - gap, w, color });
  p.push({ t: 'line', x1: x, y1: y + gap, x2: x, y2: y + arm, w, color });
}

/** Mark shapes: bore = diamond, first optic = circle, first laser = square, extra sights = triangle / numbered square. */
function drawMark(p: Prim[], kind: 'bore' | 'optic' | 'laser', idxOfKind: number, x: number, y: number, scale = 1) {
  const color = kind === 'laser' ? RED : '#000';
  crosshair(p, x, y, 0.55 * scale, 0.05, 0.01, color);
  if (kind === 'bore') {
    const r = 0.18 * scale;
    p.push({ t: 'poly', pts: [{ x, y: y - r }, { x: x + r, y }, { x, y: y + r }, { x: x - r, y }], lw: 0.014, stroke: color });
  } else if (idxOfKind === 0 && kind === 'optic') {
    p.push({ t: 'circle', cx: x, cy: y, r: 0.25 * scale, w: 0.014, stroke: color });
  } else if (idxOfKind === 0 && kind === 'laser') {
    const s = 0.2 * scale;
    p.push({ t: 'rect', x: x - s, y: y - s, w: 2 * s, h: 2 * s, lw: 0.014, stroke: color });
  } else if (idxOfKind === 1) {
    const r = 0.25 * scale;
    p.push({ t: 'poly', pts: [{ x, y: y - r }, { x: x + r * 0.87, y: y + r / 2 }, { x: x - r * 0.87, y: y + r / 2 }], lw: 0.014, stroke: color });
  } else {
    const s = 0.16 * scale;
    p.push({ t: 'rect', x: x - s, y: y - s, w: 2 * s, h: 2 * s, lw: 0.01, stroke: color });
    p.push({ t: 'text', x: x + s + 0.03, y: y - s, text: String(idxOfKind + 1), size: 7, color });
  }
}

function describe(pos: Pt, fmt: (v: number) => string) {
  const v = Math.abs(pos.y) < 0.0005 ? 'level' : `${fmt(Math.abs(pos.y))} ${pos.y > 0 ? 'up' : 'down'}`;
  const h = Math.abs(pos.x) < 0.0005 ? '' : `, ${fmt(Math.abs(pos.x))} ${pos.x > 0 ? 'right' : 'left'}`;
  return v + h;
}

/** Draws the bore mark plus every sight mark at true scale around page point (cx, cy). Returns placed centers. */
function drawMarkGroup(p: Prim[], marks: MarkInput[], cx: number, cy: number, fmt: (v: number) => string, labelSize = 7.5) {
  const centers: Layout['markCenters'] = [{ id: 'bore', label: 'BORE LASER', x: cx, y: cy }];
  drawMark(p, 'bore', 0, cx, cy);
  p.push({ t: 'text', x: cx + 0.3, y: cy + 0.32, text: 'BORE LASER', size: labelSize, bold: true });
  const counters = { optic: 0, laser: 0 };
  marks.forEach((m, i) => {
    const x = cx + m.pos.x, y = cy - m.pos.y;
    const k = m.sight.kind;
    drawMark(p, k, counters[k]++, x, y);
    const left = i % 2 === 1;
    const color = k === 'laser' ? RED : '#000';
    p.push({ t: 'text', x: left ? x - 0.32 : x + 0.32, y: y - 0.08, text: m.sight.name.toUpperCase(), size: labelSize, bold: true, align: left ? 'right' : 'left', color });
    p.push({ t: 'text', x: left ? x - 0.32 : x + 0.32, y: y + 0.08, text: describe(m.pos, fmt), size: labelSize - 1, align: left ? 'right' : 'left', color });
    centers.push({ id: m.sight.id, label: m.sight.name, x, y });
  });
  return centers;
}

function grid(p: Prim[], x0: number, y0: number, x1: number, y1: number, cx: number, cy: number) {
  for (let x = cx - Math.floor(cx - x0); x <= x1 + 1e-9; x += 1) p.push({ t: 'line', x1: x, y1: y0, x2: x, y2: y1, w: 0.005, color: Math.abs(x - cx) < 1e-9 ? AXIS : GRID });
  for (let y = cy - Math.floor(cy - y0); y <= y1 + 1e-9; y += 1) p.push({ t: 'line', x1: x0, y1: y, x2: x1, y2: y, w: 0.005, color: Math.abs(y - cy) < 1e-9 ? AXIS : GRID });
  for (let x = cx - Math.floor((cx - x0) * 4) / 4; x <= x1 + 1e-9; x += 0.25) p.push({ t: 'line', x1: x, y1: cy - 0.05, x2: x, y2: cy + 0.05, w: 0.005, color: AXIS });
  for (let y = cy - Math.floor((cy - y0) * 4) / 4; y <= y1 + 1e-9; y += 0.25) p.push({ t: 'line', x1: cx - 0.05, y1: y, x2: cx + 0.05, y2: y, w: 0.005, color: AXIS });
  p.push({ t: 'rect', x: x0, y: y0, w: x1 - x0, h: y1 - y0, lw: 0.01, stroke: AXIS });
}

/** Bounding box (relative to bore) of a mark group including shapes and a margin for labels. */
function groupBox(marks: MarkInput[]) {
  const xs = [0, ...marks.map((m) => m.pos.x)], ys = [0, ...marks.map((m) => -m.pos.y)];
  return { minX: Math.min(...xs) - 0.6, maxX: Math.max(...xs) + 0.6, minY: Math.min(...ys) - 0.6, maxY: Math.max(...ys) + 0.6 };
}

/** Place a mark group inside a box, bore centered if possible; null if it cannot fit. */
function place(marks: MarkInput[], x0: number, y0: number, x1: number, y1: number): Pt | null {
  const b = groupBox(marks);
  if (b.maxX - b.minX > x1 - x0 || b.maxY - b.minY > y1 - y0) return null;
  let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  if (cx + b.minX < x0 || cx + b.maxX > x1) cx = (x0 + x1) / 2 - (b.minX + b.maxX) / 2;
  if (cy + b.minY < y0 || cy + b.maxY > y1) cy = (y0 + y1) / 2 - (b.minY + b.maxY) / 2;
  return { x: cx, y: cy };
}

function frame(p: Prim[], size: PageSize, header: string[], footerId: string) {
  const { w, h } = PAGE[size];
  const names = ['A', 'B', 'C', 'D'];
  fiducials(size).forEach((f, i) => {
    p.push({ t: 'circle', cx: f.x, cy: f.y, r: FIDUCIAL_R, fill: '#000' });
    p.push({ t: 'circle', cx: f.x, cy: f.y, r: 0.03, fill: '#fff' });
    const right = i === 1 || i === 2;
    p.push({ t: 'text', x: f.x + (right ? -0.24 : 0.24), y: f.y + 0.05, text: names[i]!, size: 9, bold: true, align: right ? 'right' : 'left' });
  });
  header.forEach((line, i) => p.push({ t: 'text', x: w / 2, y: 0.72 + i * 0.2, text: line, size: i === 0 ? 12 : 8, bold: i === 0, align: 'center' }));
  // Calibration bars: horizontal 4.00 in and 100 mm, vertical 4.00 in.
  const bx = 1.0, by = h - 1.55;
  p.push({ t: 'line', x1: bx, y1: by, x2: bx + 4, y2: by, w: 0.02 });
  p.push({ t: 'line', x1: bx, y1: by - 0.03, x2: bx + 1, y2: by - 0.03, w: 0.06 });
  for (let i = 0; i <= 4; i++) p.push({ t: 'line', x1: bx + i, y1: by - 0.12, x2: bx + i, y2: by + 0.12, w: 0.01 });
  for (let i = 0; i <= 16; i++) p.push({ t: 'line', x1: bx + i / 4, y1: by, x2: bx + i / 4, y2: by + 0.06, w: 0.006 });
  p.push({ t: 'text', x: bx + 0.5, y: by - 0.18, text: '1.00 INCH / 25.4 MM', size: 7, bold: true, align: 'center' });
  p.push({ t: 'text', x: bx + 4.1, y: by + 0.04, text: '4.00 in', size: 7 });
  const my = by + 0.4, mm = 100 / 25.4;
  p.push({ t: 'line', x1: bx, y1: my, x2: bx + mm, y2: my, w: 0.015 });
  for (let i = 0; i <= 10; i++) p.push({ t: 'line', x1: bx + (i * 10) / 25.4, y1: my - (i % 5 === 0 ? 0.1 : 0.06), x2: bx + (i * 10) / 25.4, y2: my + (i % 5 === 0 ? 0.1 : 0.06), w: 0.006 });
  p.push({ t: 'text', x: bx + mm + 0.1, y: my + 0.04, text: '100 mm', size: 7 });
  const vx = w - 0.62, vy = h - 6.3;
  p.push({ t: 'line', x1: vx, y1: vy, x2: vx, y2: vy + 4, w: 0.02 });
  for (let i = 0; i <= 4; i++) p.push({ t: 'line', x1: vx - 0.12, y1: vy + i, x2: vx + 0.12, y2: vy + i, w: 0.01 });
  p.push({ t: 'text', x: vx, y: vy - 0.1, text: '4.00 in', size: 7, align: 'center' });
  p.push({ t: 'text', x: w / 2, y: h - 0.72, text: 'Print at ACTUAL SIZE / 100%. Turn off "Fit to page". Check both 4.00 in bars with a ruler.', size: 7.5, bold: true, align: 'center' });
  p.push({ t: 'text', x: w / 2, y: h - 0.52, text: footerId, size: 6.5, align: 'center', color: '#444' });
}

export function buildTargetLayout(tp: TargetParams): Layout {
  const { w, h } = PAGE[tp.size];
  const p: Prim[] = [];
  const warnings: string[] = [];
  let markCenters: Layout['markCenters'] = [];
  frame(p, tp.size, tp.header, tp.footerId);
  // The dry-fire page needs its full height for the bullseye; it states the distance in its own caption.
  const banner = tp.mode === 'dryfire' ? undefined : tp.banner;
  const bannerH = banner ? 0.34 : 0;
  if (banner) p.push({ t: 'text', x: w / 2, y: 0.72 + tp.header.length * 0.2 + 0.12, text: banner, size: 17, bold: true, align: 'center' });
  const x0 = 0.9, x1 = w - 0.9, y0 = 0.72 + tp.header.length * 0.2 + 0.1 + bannerH, y1 = h - (tp.checklistAtBottom?.length ? 2.0 + 0.16 * tp.checklistAtBottom.length : 2.0);

  if (tp.mode === 'single') {
    const c = place(tp.marks, x0, y0, x1, y1);
    if (!c) warnings.push('The marks do not fit on one page at this distance. Use a shorter target distance.');
    else {
      grid(p, x0, y0, x1, y1, c.x, c.y);
      markCenters = drawMarkGroup(p, tp.marks, c.x, c.y, tp.fmtOffset);
      p.push({ t: 'text', x: x0 + 0.1, y: y0 + 0.22, text: `Paper at ${tp.distanceLabel} from muzzle${tp.zeroLabel ? ` · zeroes at ${tp.zeroLabel}` : ''} · 1 in grid`, size: 8, bold: true });
    }
  } else if (tp.mode === 'multi') {
    const boxes = tp.multi ?? [];
    const [cols, rows] = tp.multiGrid ?? [2, 2];
    const bw = (x1 - x0 - 0.2 * (cols - 1)) / cols, bh = (y1 - y0 - 0.2 * (rows - 1)) / rows;
    boxes.slice(0, cols * rows).forEach((b, i) => {
      const bx0 = x0 + (i % cols) * (bw + 0.2), by0 = y0 + Math.floor(i / cols) * (bh + 0.2);
      const c = place(b.marks, bx0 + 0.05, by0 + 0.35, bx0 + bw - 0.05, by0 + bh - 0.05);
      p.push({ t: 'text', x: bx0 + 0.1, y: by0 + 0.24, text: b.label, size: cols * rows > 2 ? 11 : 13, bold: true });
      if (!c) { warnings.push(`${b.label}: marks do not fit in the box`); p.push({ t: 'rect', x: bx0, y: by0, w: bw, h: bh, lw: 0.01, stroke: AXIS }); p.push({ t: 'text', x: bx0 + bw / 2, y: by0 + bh / 2, text: 'Does not fit at this distance', size: 8, align: 'center' }); return; }
      grid(p, bx0, by0, bx0 + bw, by0 + bh, c.x, c.y);
      const centers = drawMarkGroup(p, b.marks, c.x, c.y, tp.fmtOffset, 6.5);
      if (i === 0) markCenters = centers;
    });
  } else {
    // Dry-fire: high-contrast bullseye at the bottom, bore-sight group above it.
    // If the marks need the room, the outer ring is dropped (rings are fixed sizes, never scaled).
    const bx = w / 2;
    const gb = groupBox(tp.marks), need = gb.maxY - gb.minY + 0.3;
    const rings = [2.5, 1.75, 1.0];
    const br = rings.find((r) => y1 - 2 * r - 0.3 - y0 >= need) ?? rings[0]!;
    const by = y1 - br - 0.1;
    for (const r of rings.filter((r) => r <= br)) p.push({ t: 'circle', cx: bx, cy: by, r, w: 0.03, stroke: '#000' });
    p.push({ t: 'circle', cx: bx, cy: by, r: 0.5, fill: '#000' });
    const ringText = ['1', '2', '3.5', '5'].slice(0, 2 + rings.filter((r) => r <= br).length).join(', ');
    p.push({ t: 'text', x: bx, y: by + br + 0.2, text: `DRY-FIRE / CAMERA TARGET — rings ${ringText} in`, size: 7, align: 'center' });
    const top = by - br - 0.2;
    const c = place(tp.marks, x0, y0, x1, top);
    if (!c) warnings.push('Bore-sight marks do not fit above the bullseye at this distance; use the single target for alignment.');
    else { markCenters = drawMarkGroup(p, tp.marks, c.x, c.y, tp.fmtOffset, 6.5); p.push({ t: 'text', x: x0, y: y0 + 0.2, text: `Bore-sight marks: paper at ${tp.distanceLabel} from muzzle`, size: 9, bold: true }); }
  }
  if (tp.checklistAtBottom?.length) {
    const cy0 = y1 + 0.12;
    tp.checklistAtBottom.forEach((line, i) => {
      const yy = cy0 + i * 0.16;
      if (!line.startsWith('#')) p.push({ t: 'rect', x: 1.0, y: yy - 0.09, w: 0.1, h: 0.1, lw: 0.006, stroke: '#000' });
      p.push({ t: 'text', x: line.startsWith('#') ? 1.0 : 1.15, y: yy, text: line.replace(/^#\s*/, ''), size: 6.5, bold: line.startsWith('#') });
    });
  }
  // Safety: all primitives on the page.
  return { pageWIn: w, pageHIn: h, prims: p, warnings, markCenters };
}

/** Checklist page (page 2 / back of target). */
export function buildChecklistLayout(size: PageSize, title: string, lines: string[], footerId: string): Layout {
  const { w, h } = PAGE[size];
  const p: Prim[] = [];
  p.push({ t: 'text', x: w / 2, y: 0.9, text: title, size: 14, bold: true, align: 'center' });
  let y = 1.4;
  const wrap = (t: string, size: number, widthIn: number) => {
    const max = Math.floor(widthIn / ((size / 72) * 0.5));
    const out: string[] = []; let cur = '';
    for (const word of t.split(' ')) { if ((cur + ' ' + word).trim().length > max) { out.push(cur); cur = word; } else cur = (cur + ' ' + word).trim(); }
    if (cur) out.push(cur);
    return out;
  };
  for (const line of lines) {
    if (line.startsWith('#')) { y += 0.12; p.push({ t: 'text', x: 0.9, y, text: line.replace(/^#\s*/, ''), size: 11, bold: true }); y += 0.3; continue; }
    const crit = line.startsWith('!');
    p.push({ t: 'rect', x: 0.9, y: y - 0.14, w: 0.18, h: 0.18, lw: 0.012, stroke: crit ? RED : '#000' });
    for (const [k, part] of wrap(line.replace(/^!\s*/, ''), 9.5, w - 2.2).entries()) {
      p.push({ t: 'text', x: 1.2, y: y + k * 0.17, text: part, size: 9.5, bold: crit, color: crit ? RED : '#000' });
      if (k > 0) y += 0.17;
    }
    y += 0.3;
  }
  p.push({ t: 'text', x: w / 2, y: h - 0.52, text: footerId, size: 6.5, align: 'center', color: '#444' });
  return { pageWIn: w, pageHIn: h, prims: p, warnings: [], markCenters: [] };
}

/**
 * All pages for a target. The 4-in-1 sheet uses a 2 x 2 grid when every box fits; otherwise it
 * falls back to two boxes side by side per page (taller boxes), over two pages.
 */
export function buildTargetPages(tp: TargetParams): Layout[] {
  if (tp.mode !== 'multi') return [buildTargetLayout(tp)];
  const four = buildTargetLayout({ ...tp, multiGrid: [2, 2] });
  if (four.warnings.length === 0) return [four];
  const boxes = tp.multi ?? [];
  const pages: Layout[] = [];
  for (let i = 0; i < boxes.length; i += 2) pages.push(buildTargetLayout({ ...tp, multi: boxes.slice(i, i + 2), multiGrid: [2, 1] }));
  if (pages.every((p) => p.warnings.length === 0)) return pages;
  return boxes.map((b) => buildTargetLayout({ ...tp, multi: [b], multiGrid: [1, 1] }));
}
