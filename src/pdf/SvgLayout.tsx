import type { Layout } from './layout';

/** On-screen preview drawn from the exact same primitives as the PDF (viewBox in inches). */
export function SvgLayout({ layout, className = '' }: { layout: Layout; className?: string }) {
  return (
    <svg viewBox={`0 0 ${layout.pageWIn} ${layout.pageHIn}`} className={`bg-white ${className}`} role="img" aria-label="Target preview">
      {layout.prims.map((p, i) => {
        switch (p.t) {
          case 'line': return <line key={i} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} stroke={p.color ?? '#000'} strokeWidth={p.w} />;
          case 'circle': return <circle key={i} cx={p.cx} cy={p.cy} r={p.r} fill={p.fill ?? 'none'} stroke={p.stroke ?? (p.fill ? 'none' : '#000')} strokeWidth={p.w ?? 0.01} />;
          case 'rect': return <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} fill={p.fill ?? 'none'} stroke={p.stroke ?? '#000'} strokeWidth={p.lw ?? 0.01} />;
          case 'poly': return <polygon key={i} points={p.pts.map((q) => `${q.x},${q.y}`).join(' ')} fill={p.fill ?? 'none'} stroke={p.stroke ?? '#000'} strokeWidth={p.lw} />;
          case 'text': return (
            <text key={i} x={p.x} y={p.y} fontSize={p.size / 72} fontFamily="Helvetica, Arial, sans-serif" fontWeight={p.bold ? 700 : 400} fill={p.color ?? '#000'}
              textAnchor={p.align === 'center' ? 'middle' : p.align === 'right' ? 'end' : 'start'} dominantBaseline="middle">{p.text}</text>
          );
        }
      })}
    </svg>
  );
}
