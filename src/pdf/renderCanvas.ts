import type { Layout } from './layout';

/** Raster render of a layout (used only for the generated sample photo). */
export function renderLayoutToCanvas(layout: Layout, dpi: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.round(layout.pageWIn * dpi); c.height = Math.round(layout.pageHIn * dpi);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.scale(dpi, dpi);
  for (const p of layout.prims) {
    ctx.beginPath();
    switch (p.t) {
      case 'line': ctx.strokeStyle = p.color ?? '#000'; ctx.lineWidth = p.w; ctx.moveTo(p.x1, p.y1); ctx.lineTo(p.x2, p.y2); ctx.stroke(); break;
      case 'circle': ctx.arc(p.cx, p.cy, p.r, 0, Math.PI * 2); if (p.fill) { ctx.fillStyle = p.fill; ctx.fill(); } if (p.stroke || !p.fill) { ctx.strokeStyle = p.stroke ?? '#000'; ctx.lineWidth = p.w ?? 0.01; ctx.stroke(); } break;
      case 'rect': if (p.fill) { ctx.fillStyle = p.fill; ctx.fillRect(p.x, p.y, p.w, p.h); } ctx.strokeStyle = p.stroke ?? '#000'; ctx.lineWidth = p.lw ?? 0.01; ctx.strokeRect(p.x, p.y, p.w, p.h); break;
      case 'poly': p.pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); ctx.strokeStyle = p.stroke ?? '#000'; ctx.lineWidth = p.lw; ctx.stroke(); break;
      case 'text': ctx.fillStyle = p.color ?? '#000'; ctx.font = `${p.bold ? 'bold ' : ''}${p.size / 72}px Helvetica, Arial, sans-serif`; ctx.textAlign = p.align ?? 'left'; ctx.textBaseline = 'middle'; ctx.fillText(p.text, p.x, p.y); break;
    }
  }
  return c;
}
