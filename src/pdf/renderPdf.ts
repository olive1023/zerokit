import { jsPDF } from 'jspdf';
import type { Layout, Prim } from './layout';

function hex(c: string | undefined, fallback = '#000000') {
  const h = (c ?? fallback).replace('#', '');
  const f = h.length === 3 ? h.split('').map((x) => x + x).join('') : h;
  return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)] as const;
}

export function drawPrims(doc: jsPDF, prims: Prim[]) {
  for (const p of prims) {
    switch (p.t) {
      case 'line':
        doc.setDrawColor(...hex(p.color)); doc.setLineWidth(p.w);
        doc.line(p.x1, p.y1, p.x2, p.y2);
        break;
      case 'circle': {
        const style = p.fill && p.stroke ? 'FD' : p.fill ? 'F' : 'S';
        if (p.fill) doc.setFillColor(...hex(p.fill));
        doc.setDrawColor(...hex(p.stroke)); doc.setLineWidth(p.w ?? 0.01);
        doc.circle(p.cx, p.cy, p.r, style);
        break;
      }
      case 'rect': {
        const style = p.fill && p.stroke ? 'FD' : p.fill ? 'F' : 'S';
        if (p.fill) doc.setFillColor(...hex(p.fill));
        doc.setDrawColor(...hex(p.stroke)); doc.setLineWidth(p.lw ?? 0.01);
        doc.rect(p.x, p.y, p.w, p.h, style);
        break;
      }
      case 'poly': {
        doc.setDrawColor(...hex(p.stroke)); doc.setLineWidth(p.lw);
        const [first, ...rest] = p.pts;
        if (!first) break;
        const deltas = rest.map((q, i) => { const prev = i === 0 ? first : rest[i - 1]!; return [q.x - prev.x, q.y - prev.y]; });
        doc.lines(deltas, first.x, first.y, [1, 1], p.fill ? 'FD' : 'S', true);
        break;
      }
      case 'text':
        doc.setTextColor(...hex(p.color)); doc.setFont('helvetica', p.bold ? 'bold' : 'normal'); doc.setFontSize(p.size);
        doc.text(p.text, p.x, p.y, { align: p.align ?? 'left', baseline: 'middle' });
        break;
    }
  }
}

/** Vector PDF in inches. Every page must share one page size. */
export function layoutsToPdf(layouts: Layout[], format: 'letter' | 'a4' | [number, number], orientation: 'portrait' | 'landscape' = 'portrait'): jsPDF {
  const doc = new jsPDF({ orientation, unit: 'in', format });
  doc.viewerPreferences({ PrintScaling: 'None' });
  layouts.forEach((l, i) => { if (i > 0) doc.addPage(); drawPrims(doc, l.prims); });
  return doc;
}
