import { useEffect, useState, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { X, AlertTriangle, Info } from 'lucide-react';

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' | 'subtle'; icon?: ReactNode; small?: boolean };
export function Button({ variant = 'subtle', icon, small, className = '', children, ...rest }: BtnProps) {
  const v = {
    primary: 'bg-amber-500 text-ink-950 hover:bg-amber-400 font-semibold',
    ghost: 'bg-transparent hover:bg-ink-800 text-ink-100',
    danger: 'bg-danger/15 text-danger border border-danger/40 hover:bg-danger/25',
    subtle: 'bg-ink-800 border border-ink-700 hover:border-ink-600 text-ink-100',
  }[variant];
  return (
    <button {...rest} className={`inline-flex items-center justify-center gap-2 rounded-md ${small ? 'min-h-[36px] px-2.5 text-sm' : 'min-h-[44px] px-4'} disabled:opacity-40 disabled:pointer-events-none transition-colors ${v} ${className}`}>
      {icon}{children}
    </button>
  );
}

export function Card({ title, actions, children, className = '' }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`bg-ink-850 border border-ink-700 rounded-xl p-4 ${className}`}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-2 mb-3">
          {title && <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-300">{title}</h2>}
          {actions && <div className="flex gap-2 flex-wrap">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Field({ label, hint, children, error }: { label: string; hint?: ReactNode; children: ReactNode; error?: string | null }) {
  return (
    <label className="flex flex-col gap-1 text-sm min-w-0">
      <span className="text-ink-300">{label}</span>
      {children}
      {hint && !error && <span className="text-xs text-ink-400">{hint}</span>}
      {error && <span className="text-xs text-danger">{error}</span>}
    </label>
  );
}

/** Number input that displays a converted value and commits the stored (canonical) value. */
export function NumberInput({ value, onChange, toDisplay = (v) => v, fromDisplay = (v) => v, unit, step = 'any', min, max, digits = 3, ariaLabel, allowNull }: {
  value: number | null; onChange: (v: number | null) => void; toDisplay?: (v: number) => number; fromDisplay?: (v: number) => number;
  unit?: string; step?: string | number; min?: number; max?: number; digits?: number; ariaLabel?: string; allowNull?: boolean;
}) {
  const show = (v: number | null) => (v == null ? '' : String(+toDisplay(v).toFixed(digits)));
  const [text, setText] = useState(show(value));
  const [err, setErr] = useState(false);
  useEffect(() => { setText(show(value)); setErr(false); }, [value, toDisplay]); // eslint-disable-line react-hooks/exhaustive-deps
  const commit = (t: string) => {
    if (t.trim() === '' && allowNull) { setErr(false); onChange(null); return; }
    const n = Number(t);
    if (!Number.isFinite(n) || (min != null && n < min) || (max != null && n > max)) { setErr(true); return; }
    setErr(false);
    onChange(fromDisplay(n));
  };
  return (
    <div className="flex items-stretch">
      <input aria-label={ariaLabel} inputMode="decimal" className={`w-full num ${unit ? 'rounded-r-none' : ''} ${err ? 'border-danger' : ''}`} type="text" step={step}
        value={text} onChange={(e) => { setText(e.target.value); const n = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(n) && (min == null || n >= min) && (max == null || n <= max)) { setErr(false); onChange(fromDisplay(n)); } }}
        onBlur={(e) => commit(e.target.value)} />
      {unit && <span className="flex items-center px-2 text-xs text-ink-400 bg-ink-800 border border-l-0 border-ink-700 rounded-r-md">{unit}</span>}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, ariaLabel }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; ariaLabel?: string }) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="inline-flex flex-wrap bg-ink-900 border border-ink-700 rounded-md p-0.5 gap-0.5">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={`min-h-[38px] px-3 rounded text-sm ${value === o.value ? 'bg-amber-500 text-ink-950 font-semibold' : 'text-ink-300 hover:bg-ink-800'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose?: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`bg-ink-850 border border-ink-700 w-full ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'} rounded-t-2xl sm:rounded-2xl max-h-[92vh] overflow-auto`}>
        <div className="flex items-center justify-between p-4 border-b border-ink-700 sticky top-0 bg-ink-850 z-10">
          <h2 className="font-semibold">{title}</h2>
          {onClose && <Button variant="ghost" small onClick={onClose} aria-label="Close" icon={<X size={18} />} />}
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}

export function Banner({ tone = 'info', children, action }: { tone?: 'info' | 'warn' | 'danger' | 'ok'; children: ReactNode; action?: ReactNode }) {
  const c = { info: 'border-ink-600 bg-ink-800 text-ink-100', warn: 'border-amber-500/50 bg-amber-500/10 text-amber-400', danger: 'border-danger/60 bg-danger/10 text-danger', ok: 'border-ok/50 bg-ok/10 text-ok' }[tone];
  return (
    <div className={`flex items-start gap-3 border rounded-lg p-3 text-sm ${c}`}>
      {tone === 'info' || tone === 'ok' ? <Info size={18} className="shrink-0 mt-0.5" /> : <AlertTriangle size={18} className="shrink-0 mt-0.5" />}
      <div className="flex-1 min-w-0">{children}</div>
      {action}
    </div>
  );
}

export function QuickButtons({ values, onPick, label }: { values: { v: number; label: string }[]; onPick: (v: number) => void; label?: string }) {
  return (
    <div className="flex flex-wrap gap-1.5" aria-label={label}>
      {values.map((q) => <Button key={q.label} small onClick={() => onPick(q.v)}>{q.label}</Button>)}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="text-center text-ink-400 py-10 text-sm">{children}</div>;
}

type ClaudeWin = { claude?: { use: (n: string) => Promise<unknown> } };
/** True when running inside a claude.ai artifact viewer. */
export const inArtifact = () => typeof window !== 'undefined' && !!(window as unknown as ClaudeWin).claude?.use;

/** Save a generated file. Uses the artifact viewer's downloads capability when present, else a normal browser download. */
export async function download(filename: string, blob: Blob): Promise<string | null> {
  const cw = (window as unknown as ClaudeWin).claude;
  if (cw?.use) {
    const dl = (await cw.use('downloads')) as { save: (r: { filename: string; data: Blob }) => Promise<unknown> } | null;
    if (!dl) return 'Saving files is not available in this view.';
    try { await dl.save({ filename, data: blob }); return null; }
    catch (e) { const code = (e as { code?: string }).code; return code === 'declined' ? null : `Could not save the file (${code ?? 'error'}).`; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return null;
}
