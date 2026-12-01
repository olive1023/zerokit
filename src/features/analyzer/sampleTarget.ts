import { buildTargetLayout, fiducials, PAGE, type Prim } from '../../pdf/layout';
import { renderLayoutToCanvas } from '../../pdf/renderCanvas';
import { applyH, computeHomography, invertH } from '../../core/homography';
import type { Pt } from '../../data/types';

/** Known answer: holes relative to the point of aim (page center), inches, +y up. MPI = (-0.60, -1.50). */
export const SAMPLE_HOLES: Pt[] = [{ x: -0.9, y: -1.2 }, { x: -0.3, y: -1.8 }, { x: -0.6, y: -1.1 }, { x: -0.85, y: -1.75 }, { x: -0.35, y: -1.65 }];
export const SAMPLE_DISTANCE_IN = 360;

export interface Sample { blob: Blob; width: number; height: number; fiducialsPx: Pt[]; poaPx: Pt; holesPx: Pt[] }

export async function makeSampleTarget(): Promise<Sample> {
  const size = 'letter' as const;
  const { w, h } = PAGE[size];
  const layout = buildTargetLayout({ size, mode: 'dryfire', header: ['SAMPLE TARGET — known answer: MPI 0.60 in left, 1.50 in low at 30 ft'], footerId: 'ZeroKit v1 | LTR | sample', marks: [], distanceLabel: '30 ft', fmtOffset: (v) => v.toFixed(2) });
  // Replace the bullseye placement: draw an aiming cross at page center.
  const cx = w / 2, cy = h / 2;
  const extra: Prim[] = [
    { t: 'circle', cx, cy, r: 0.75, w: 0.02, stroke: '#000' },
    { t: 'line', x1: cx - 1.2, y1: cy, x2: cx + 1.2, y2: cy, w: 0.015 },
    { t: 'line', x1: cx, y1: cy - 1.2, x2: cx, y2: cy + 1.2, w: 0.015 },
  ];
  const page = { ...layout, prims: [...layout.prims.filter((p) => !(p.t === 'circle' && Math.abs(p.r - 2.5) < 1e-6)), ...extra] };
  const dpi = 150;
  const src = renderLayoutToCanvas(page, dpi);
  const sctx = src.getContext('2d')!;
  for (const hole of SAMPLE_HOLES) {
    sctx.beginPath(); sctx.arc((cx + hole.x) * dpi, (cy - hole.y) * dpi, (0.355 / 2) * dpi, 0, Math.PI * 2);
    sctx.fillStyle = '#1a1a1a'; sctx.fill();
    sctx.beginPath(); sctx.arc((cx + hole.x) * dpi, (cy - hole.y) * dpi, (0.355 / 2 + 0.02) * dpi, 0, Math.PI * 2);
    sctx.strokeStyle = '#6b6b6b'; sctx.lineWidth = 2; sctx.stroke();
  }
  // Perspective warp: page corners (src px) -> tilted quad in the output photo.
  const W = 1400, H = 1800;
  const srcCorners = [{ x: 0, y: 0 }, { x: src.width, y: 0 }, { x: src.width, y: src.height }, { x: 0, y: src.height }];
  const dstCorners = [{ x: 170, y: 120 }, { x: 1250, y: 190 }, { x: 1330, y: 1700 }, { x: 80, y: 1630 }];
  const Hm = computeHomography(srcCorners, dstCorners);
  const Hi = invertH(Hm);
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const octx = out.getContext('2d')!;
  const sd = sctx.getImageData(0, 0, src.width, src.height).data;
  const od = octx.createImageData(W, H);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = applyH(Hi, { x: x + 0.5, y: y + 0.5 });
    const i = (y * W + x) * 4;
    const sx = Math.floor(s.x), sy = Math.floor(s.y);
    const shade = 0.85 + 0.15 * (x / W);
    if (sx >= 0 && sy >= 0 && sx < src.width && sy < src.height) {
      const j = (sy * src.width + sx) * 4;
      const n = (rnd() - 0.5) * 18;
      od.data[i] = sd[j]! * shade * 0.97 + n; od.data[i + 1] = sd[j + 1]! * shade * 0.95 + n; od.data[i + 2] = sd[j + 2]! * shade * 0.9 + n;
    } else { od.data[i] = 70 + rnd() * 10; od.data[i + 1] = 62 + rnd() * 10; od.data[i + 2] = 55 + rnd() * 10; }
    od.data[i + 3] = 255;
  }
  octx.putImageData(od, 0, 0);
  octx.filter = 'blur(0.6px)';
  octx.drawImage(out, 0, 0);
  const toPx = (pIn: Pt) => applyH(Hm, { x: pIn.x * dpi, y: pIn.y * dpi });
  const blob = await new Promise<Blob>((res) => out.toBlob((b) => res(b!), 'image/jpeg', 0.9));
  return {
    blob, width: W, height: H,
    fiducialsPx: fiducials(size).map(toPx),
    poaPx: toPx({ x: cx, y: cy }),
    holesPx: SAMPLE_HOLES.map((hh) => toPx({ x: cx + hh.x, y: cy - hh.y })),
  };
}
