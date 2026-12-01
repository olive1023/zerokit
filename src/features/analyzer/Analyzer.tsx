import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ImagePlus, Minus, Plus, RotateCcw, Save, Trash2, Undo2, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Move, Wand2, Repeat } from 'lucide-react';
import { useApp } from '../../state';
import type { Pt, ZeroLogEntry } from '../../data/types';
import { uid } from '../../data/types';
import { applyH, computeHomography, invertH, type H } from '../../core/homography';
import { groupStats } from '../../core/group';
import { correction, describeCorrection } from '../../core/corrections';
import { offsetToUnits } from '../../core/angles';
import { distanceField, formatDistance, formatOffset, offsetField } from '../../core/units';
import { fiducials, PAGE, type PageSize } from '../../pdf/layout';
import { getPrintScale } from '../targets/printScale';
import { store } from '../../data/store';
import { Banner, Button, Card, Empty, Field, NumberInput, Segmented } from '../../ui/kit';
import { makeSampleTarget, type Sample } from './sampleTarget';

type Method = 'fiducial' | 'rect' | 'two';
type Step = 'cal' | 'poa' | 'shots';
interface Img { bmp: ImageBitmap; blob: Blob; w: number; h: number }

async function loadImage(file: Blob): Promise<Img> {
  const raw = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const s = Math.min(1, 3000 / Math.max(raw.width, raw.height));
  const c = document.createElement('canvas');
  c.width = Math.round(raw.width * s); c.height = Math.round(raw.height * s);
  c.getContext('2d')!.drawImage(raw, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/jpeg', 0.85));
  return { bmp: await createImageBitmap(c), blob, w: c.width, h: c.height };
}

const CAL_LABELS: Record<Method, string[]> = {
  fiducial: ['A (top left)', 'B (top right)', 'C (bottom right)', 'D (bottom left)'],
  rect: ['Top-left corner', 'Top-right corner', 'Bottom-right corner', 'Bottom-left corner'],
  two: ['First reference point', 'Second reference point'],
};

export function AnalyzerTab() {
  const { active, ammo, units, user, saveProfile } = useApp();
  const [img, setImg] = useState<Img | null>(null);
  const [sample, setSample] = useState<Sample | null>(null);
  const [method, setMethod] = useState<Method>('fiducial');
  const [pageSize, setPageSize] = useState<PageSize>('letter');
  const [rectIn, setRectIn] = useState({ w: 4, h: 4 });
  const [twoIn, setTwoIn] = useState(1);
  const [cal, setCal] = useState<Pt[]>([]);
  const [poa, setPoa] = useState<Pt | null>(null);
  const [shots, setShots] = useState<Pt[]>([]);
  const [excluded, setExcluded] = useState<number[]>([]);
  const [step, setStep] = useState<Step>('cal');
  const [distanceIn, setDistance] = useState(active?.setup.zeroDistanceIn ?? 360);
  const [sightId, setSightId] = useState(active?.sights[0]?.id ?? '');
  const [lot, setLot] = useState(active?.ammoLot ?? '');
  const [selected, setSelected] = useState<{ set: Step; i: number } | null>(null);
  const [panMode, setPanMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [confirmOf, setConfirmOf] = useState<string | undefined>();
  const [checkBar, setCheckBar] = useState<Pt[]>([]);
  const [checkingBar, setCheckingBar] = useState(false);

  useEffect(() => { if (active) { setDistance(active.setup.zeroDistanceIn); setSightId(active.sights[0]?.id ?? ''); setLot(active.ammoLot ?? ''); } }, [active]);

  const sight = active?.sights.find((s) => s.id === sightId);
  const ammoRec = ammo.find((a) => a.id === active?.ammoId);
  const bulletD = ammoRec?.bulletDiameterIn ?? 0.3;
  const needCal = method === 'two' ? 2 : 4;

  const H = useMemo<H | null>(() => {
    if (cal.length < needCal) return null;
    try {
      if (method === 'two') {
        const d = Math.hypot(cal[1]!.x - cal[0]!.x, cal[1]!.y - cal[0]!.y);
        if (d < 1) return null;
        const s = twoIn / d;
        return [s, 0, 0, 0, -s, 0, 0, 0, 1];
      }
      let dst: Pt[];
      if (method === 'fiducial') {
        const ps = getPrintScale(pageSize);
        const { w, h } = PAGE[pageSize];
        dst = fiducials(pageSize).map((f) => ({ x: w / 2 + (f.x - w / 2) * (ps?.scaleX ?? 1), y: -(h / 2 + (f.y - h / 2) * (ps?.scaleY ?? 1)) }));
      } else dst = [{ x: 0, y: 0 }, { x: rectIn.w, y: 0 }, { x: rectIn.w, y: -rectIn.h }, { x: 0, y: -rectIn.h }];
      return computeHomography(cal, dst);
    } catch { return null; }
  }, [cal, method, needCal, pageSize, rectIn, twoIn]);
  const Hinv = useMemo(() => (H ? invertH(H) : null), [H]);
  const calError = cal.length >= needCal && !H ? 'Those points do not form a valid shape. Drag them onto the right marks or clear and re-tap.' : null;

  const shotsIn = useMemo(() => (H ? shots.map((p) => applyH(H, p)) : []), [H, shots]);
  const poaIn = H && poa ? applyH(H, poa) : null;
  const stats = useMemo(() => groupStats(shotsIn, excluded), [shotsIn, excluded]);
  const corr = stats && poaIn && sight ? correction(stats.mpi, poaIn, distanceIn, sight) : null;
  const fmt = (v: number) => formatOffset(v, units);
  const corrText = corr && sight ? [describeCorrection(corr.elevation, fmt, formatDistance(distanceIn, units)), describeCorrection(corr.windage, fmt, formatDistance(distanceIn, units))].map((t) => `${sight.name}: ${t}`) : [];
  const barLen = H && checkBar.length === 2 ? Math.hypot(applyH(H, checkBar[0]!).x - applyH(H, checkBar[1]!).x, applyH(H, checkBar[0]!).y - applyH(H, checkBar[1]!).y) : null;

  const reset = () => { setCal([]); setPoa(null); setShots([]); setExcluded([]); setStep('cal'); setSelected(null); setSaved(null); setCheckBar([]); };
  const onFile = async (f: File | undefined) => { if (!f) return; setBusy(true); try { setImg(await loadImage(f)); setSample(null); reset(); } finally { setBusy(false); } };
  const loadSample = async () => {
    setBusy(true);
    try { const s = await makeSampleTarget(); setSample(s); setImg(await loadImage(s.blob)); reset(); setMethod('fiducial'); setPageSize('letter'); setDistance(360); }
    finally { setBusy(false); }
  };
  const autoSample = () => { if (!sample) return; setCal(sample.fiducialsPx); setPoa(sample.poaPx); setShots(sample.holesPx); setExcluded([]); setStep('shots'); };

  // ---------- canvas viewer ----------
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loupeRef = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState({ s: 1, tx: 0, ty: 0 });
  const [cssW, setCssW] = useState(600);
  const [loupe, setLoupe] = useState<{ sx: number; sy: number; p: Pt } | null>(null);
  const cssH = Math.min(Math.round(cssW * 1.3), typeof window !== 'undefined' ? Math.round(window.innerHeight * 0.72) : 700);

  const fit = useCallback(() => {
    if (!img) return;
    const s = Math.min(cssW / img.w, cssH / img.h);
    setView({ s, tx: (cssW - img.w * s) / 2, ty: (cssH - img.h * s) / 2 });
  }, [img, cssW, cssH]);
  useEffect(() => { fit(); }, [img]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = wrapRef.current; if (!el) return;
    const ro = new ResizeObserver(() => setCssW(el.clientWidth));
    ro.observe(el); setCssW(el.clientWidth);
    return () => ro.disconnect();
  }, [img]);

  const toImg = (sx: number, sy: number): Pt => ({ x: (sx - view.tx) / view.s, y: (sy - view.ty) / view.s });

  const tgtCircle = (cIn: Pt, r: number) => {
    if (!Hinv) return [];
    return Array.from({ length: 33 }, (_, i) => applyH(Hinv, { x: cIn.x + r * Math.cos((i / 32) * Math.PI * 2), y: cIn.y + r * Math.sin((i / 32) * Math.PI * 2) }));
  };

  useEffect(() => {
    const c = canvasRef.current; if (!c || !img) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = cssW * dpr; c.height = cssH * dpr;
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#07090b'; ctx.fillRect(0, 0, cssW, cssH);
    ctx.save(); ctx.translate(view.tx, view.ty); ctx.scale(view.s, view.s);
    ctx.drawImage(img.bmp, 0, 0);
    const px = 1 / view.s;
    const dot = (p: Pt, color: string, label?: string, ring = 9) => {
      ctx.strokeStyle = '#000'; ctx.lineWidth = 4 * px; ctx.beginPath(); ctx.arc(p.x, p.y, ring * px, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = color; ctx.lineWidth = 2 * px; ctx.beginPath(); ctx.arc(p.x, p.y, ring * px, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p.x - 14 * px, p.y); ctx.lineTo(p.x + 14 * px, p.y); ctx.moveTo(p.x, p.y - 14 * px); ctx.lineTo(p.x, p.y + 14 * px); ctx.lineWidth = 1.2 * px; ctx.stroke();
      if (label) { ctx.font = `bold ${13 * px}px system-ui`; ctx.fillStyle = '#000'; ctx.fillText(label, p.x + 12 * px + 1 * px, p.y - 10 * px + 1 * px); ctx.fillStyle = color; ctx.fillText(label, p.x + 12 * px, p.y - 10 * px); }
    };
    const poly = (pts: Pt[], color: string, w = 2, dash: number[] = []) => { if (!pts.length) return; ctx.setLineDash(dash.map((d) => d * px)); ctx.strokeStyle = color; ctx.lineWidth = w * px; ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke(); ctx.setLineDash([]); };
    if (cal.length === 4 && method !== 'two') poly([...cal, cal[0]!], '#60a5fa', 1.5, [6, 4]);
    cal.forEach((p, i) => dot(p, '#60a5fa', method === 'fiducial' ? 'ABCD'[i] : String(i + 1)));
    checkBar.forEach((p) => dot(p, '#a78bfa', undefined, 6));
    if (poa) dot(poa, '#3ecf8e', 'POA', 11);
    shots.forEach((p, i) => {
      const ex = excluded.includes(i);
      const ring = H ? tgtCircle(applyH(H, p), bulletD / 2) : [];
      if (ring.length) poly(ring, ex ? '#8696a8' : '#f59e0b', ex ? 1.5 : 2, ex ? [3, 3] : []);
      dot(p, ex ? '#8696a8' : '#f59e0b', String(i + 1), 4);
    });
    if (stats && Hinv) {
      const mpiPx = applyH(Hinv, stats.mpi);
      ctx.strokeStyle = '#ff4d4f'; ctx.lineWidth = 2.5 * px; ctx.beginPath();
      ctx.moveTo(mpiPx.x - 26 * px, mpiPx.y); ctx.lineTo(mpiPx.x + 26 * px, mpiPx.y); ctx.moveTo(mpiPx.x, mpiPx.y - 26 * px); ctx.lineTo(mpiPx.x, mpiPx.y + 26 * px); ctx.stroke();
      ctx.font = `bold ${13 * px}px system-ui`; ctx.fillStyle = '#ff4d4f'; ctx.fillText('MPI', mpiPx.x + 8 * px, mpiPx.y + 20 * px);
      poly(tgtCircle(stats.mpi, stats.meanRadiusIn), '#ff4d4f', 1.5, [4, 4]);
      if (stats.esPair) poly([shots[stats.esPair[0]]!, shots[stats.esPair[1]]!], '#a78bfa', 1.5);
    }
    if (selected) {
      const p = selected.set === 'cal' ? cal[selected.i] : selected.set === 'poa' ? poa : shots[selected.i];
      if (p) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 * px; ctx.setLineDash([3 * px, 3 * px]); ctx.strokeRect(p.x - 18 * px, p.y - 18 * px, 36 * px, 36 * px); ctx.setLineDash([]); }
    }
    ctx.restore();
  });

  useEffect(() => {
    const lc = loupeRef.current; if (!lc || !loupe || !img) return;
    const size = 150, zoom = 3;
    const dpr = window.devicePixelRatio || 1;
    lc.width = size * dpr; lc.height = size * dpr;
    const ctx = lc.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const span = size / (view.s * zoom);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img.bmp, loupe.p.x - span / 2, loupe.p.y - span / 2, span, span, 0, 0, size, size);
    ctx.strokeStyle = '#ff4d4f'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(size / 2, 0); ctx.lineTo(size / 2, size / 2 - 4); ctx.moveTo(size / 2, size / 2 + 4); ctx.lineTo(size / 2, size); ctx.moveTo(0, size / 2); ctx.lineTo(size / 2 - 4, size / 2); ctx.moveTo(size / 2 + 4, size / 2); ctx.lineTo(size, size / 2); ctx.stroke();
  }, [loupe, img, view.s]);

  // pointer handling
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ kind: 'place' | 'drag' | 'pan' | 'pinch'; target?: { set: Step; i: number }; start?: { x: number; y: number; tx: number; ty: number }; pinch?: { d: number; cx: number; cy: number; s: number; tx: number; ty: number } } | null>(null);

  const local = (e: React.PointerEvent) => { const r = canvasRef.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const hit = (sp: { x: number; y: number }) => {
    const sets: { set: Step; pts: Pt[] }[] = [{ set: 'shots', pts: shots }, { set: 'poa', pts: poa ? [poa] : [] }, { set: 'cal', pts: cal }];
    for (const s of sets) for (let i = 0; i < s.pts.length; i++) {
      const q = s.pts[i]!; if (Math.hypot(q.x * view.s + view.tx - sp.x, q.y * view.s + view.ty - sp.y) < 22) return { set: s.set, i };
    }
    return null;
  };
  const movePoint = (t: { set: Step; i: number }, p: Pt) => {
    if (t.set === 'cal') setCal((a) => a.map((q, j) => (j === t.i ? p : q)));
    else if (t.set === 'poa') setPoa(p);
    else setShots((a) => a.map((q, j) => (j === t.i ? p : q)));
  };
  const place = (p: Pt) => {
    if (checkingBar) { setCheckBar((a) => { const n = [...a, p].slice(-2); if (n.length === 2) setCheckingBar(false); return n; }); return; }
    if (step === 'cal') {
      if (cal.length < needCal) { const n = [...cal, p]; setCal(n); setSelected({ set: 'cal', i: n.length - 1 }); if (n.length === needCal) setStep('poa'); }
    } else if (step === 'poa') { setPoa(p); setSelected({ set: 'poa', i: 0 }); setStep('shots'); }
    else { setShots((a) => { setSelected({ set: 'shots', i: a.length }); return [...a, p]; }); }
  };

  const onDown = (e: React.PointerEvent) => {
    if (!img) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    const sp = local(e);
    pointers.current.set(e.pointerId, sp);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = { kind: 'pinch', pinch: { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), cx: (a!.x + b!.x) / 2, cy: (a!.y + b!.y) / 2, s: view.s, tx: view.tx, ty: view.ty } };
      setLoupe(null); return;
    }
    if (panMode || e.button === 1 || e.button === 2) { gesture.current = { kind: 'pan', start: { x: sp.x, y: sp.y, tx: view.tx, ty: view.ty } }; return; }
    const h = hit(sp);
    if (h) { gesture.current = { kind: 'drag', target: h }; setSelected(h); }
    else gesture.current = { kind: 'place' };
    setLoupe({ sx: sp.x, sy: sp.y, p: toImg(sp.x, sp.y) });
  };
  const onMove = (e: React.PointerEvent) => {
    const g = gesture.current; if (!g) return;
    const sp = local(e);
    pointers.current.set(e.pointerId, sp);
    if (g.kind === 'pinch' && pointers.current.size >= 2 && g.pinch) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y), cx = (a!.x + b!.x) / 2, cy = (a!.y + b!.y) / 2;
      const s = Math.min(20, Math.max(0.05, g.pinch.s * (d / g.pinch.d)));
      const ix = (g.pinch.cx - g.pinch.tx) / g.pinch.s, iy = (g.pinch.cy - g.pinch.ty) / g.pinch.s;
      setView({ s, tx: cx - ix * s, ty: cy - iy * s });
    } else if (g.kind === 'pan' && g.start) setView((v) => ({ ...v, tx: g.start!.tx + sp.x - g.start!.x, ty: g.start!.ty + sp.y - g.start!.y }));
    else if (g.kind === 'drag' && g.target) { const p = toImg(sp.x, sp.y); movePoint(g.target, p); setLoupe({ sx: sp.x, sy: sp.y, p }); }
    else if (g.kind === 'place') setLoupe({ sx: sp.x, sy: sp.y, p: toImg(sp.x, sp.y) });
  };
  const onUp = (e: React.PointerEvent) => {
    const g = gesture.current;
    pointers.current.delete(e.pointerId);
    if (g?.kind === 'place' && pointers.current.size === 0) { const sp = local(e); place(toImg(sp.x, sp.y)); }
    if (pointers.current.size === 0) gesture.current = null;
    setLoupe(null);
  };
  const onWheel = (e: React.WheelEvent) => {
    const sp = { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY };
    const k = Math.exp(-e.deltaY * 0.0015);
    setView((v) => { const s = Math.min(20, Math.max(0.05, v.s * k)); const ix = (sp.x - v.tx) / v.s, iy = (sp.y - v.ty) / v.s; return { s, tx: sp.x - ix * s, ty: sp.y - iy * s }; });
  };
  const zoomBy = (k: number) => setView((v) => { const s = Math.min(20, Math.max(0.05, v.s * k)); const cx = cssW / 2, cy = cssH / 2; const ix = (cx - v.tx) / v.s, iy = (cy - v.ty) / v.s; return { s, tx: cx - ix * s, ty: cy - iy * s }; });
  const nudge = (dx: number, dy: number) => {
    if (!selected) return;
    const p = selected.set === 'cal' ? cal[selected.i] : selected.set === 'poa' ? poa : shots[selected.i];
    if (p) movePoint(selected, { x: p.x + dx, y: p.y + dy });
  };
  const undo = () => {
    if (step === 'shots' && shots.length) { setShots(shots.slice(0, -1)); setExcluded(excluded.filter((i) => i < shots.length - 1)); }
    else if (step === 'shots' || step === 'poa') { if (poa) { setPoa(null); setStep('poa'); } else { setCal(cal.slice(0, -1)); setStep('cal'); } }
    else setCal(cal.slice(0, -1));
    setSelected(null);
  };

  const saveGroup = async () => {
    if (!active || !stats || !sight) return;
    const photoId = uid();
    if (img) await store.addPhoto({ id: photoId, userId: user.id, blob: img.blob, width: img.w, height: img.h });
    const entry: ZeroLogEntry = {
      id: uid(), userId: user.id, profileId: active.id, sightId: sight.id, sightName: sight.name, date: new Date().toISOString(),
      distanceIn, ammoName: ammoRec?.name ?? '', ammoLot: lot || undefined, shots: shotsIn, excludedShotIdx: excluded,
      mpi: stats.mpi, extremeSpreadIn: stats.extremeSpreadIn, meanRadiusIn: stats.meanRadiusIn, correctionText: corrText,
      photoId: img ? photoId : undefined, confirmsEntryId: confirmOf,
    };
    await store.addZero(entry);
    await saveProfile({ ...active, ammoLot: lot || active.ammoLot, lastZero: { date: entry.date.slice(0, 10), distanceIn, sightId: sight.id, ammoId: active.ammoId, ammoLot: lot || undefined } });
    setSaved(entry.id);
  };
  const confirmationGroup = () => { setConfirmOf(saved ?? undefined); setShots([]); setExcluded([]); setStep('shots'); setSaved(null); };

  if (!active) return <Empty>Create a profile first.</Empty>;
  const stepHint = checkingBar ? `Tap both ends of the 4.00 in bar (${checkBar.length}/2)` : step === 'cal' ? `Tap ${CAL_LABELS[method][cal.length] ?? 'done'} (${cal.length}/${needCal})` : step === 'poa' ? 'Tap your point of aim (where the dot/laser was held)' : 'Tap the CENTER of each bullet hole. Tap an existing shot to select it.';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] gap-4">
      <div className="flex flex-col gap-3 min-w-0">
        <Card title="Target photo" actions={<>
          <label className="inline-flex"><input type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFile(e.target.files?.[0])} /><span className="inline-flex items-center gap-2 rounded-md min-h-[36px] px-2.5 text-sm bg-amber-500 text-ink-950 font-semibold cursor-pointer"><Camera size={16} /> Camera</span></label>
          <label className="inline-flex"><input type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} /><span className="inline-flex items-center gap-2 rounded-md min-h-[36px] px-2.5 text-sm bg-ink-800 border border-ink-700 cursor-pointer"><ImagePlus size={16} /> Upload</span></label>
          <Button small onClick={loadSample} disabled={busy}>Sample target</Button>
        </>}>
          {busy && <p className="text-sm text-ink-400 mb-2">Preparing image…</p>}
          {!img ? <Empty>Take a photo of your target, upload one, or load the sample target to try it out. Hold the phone as square to the target as you can and fill the frame with the whole sheet.</Empty> : (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Segmented ariaLabel="Step" value={step} onChange={(s) => setStep(s)} options={[{ value: 'cal', label: '1 Calibrate' }, { value: 'poa', label: '2 Aim point' }, { value: 'shots', label: '3 Shots' }]} />
                <Button small variant={panMode ? 'primary' : 'subtle'} icon={<Move size={14} />} onClick={() => setPanMode(!panMode)}>{panMode ? 'Panning' : 'Pan'}</Button>
                <Button small aria-label="Zoom in" icon={<Plus size={14} />} onClick={() => zoomBy(1.4)} />
                <Button small aria-label="Zoom out" icon={<Minus size={14} />} onClick={() => zoomBy(1 / 1.4)} />
                <Button small onClick={fit}>Fit</Button>
                <Button small icon={<Undo2 size={14} />} onClick={undo}>Undo</Button>
                <Button small variant="danger" icon={<RotateCcw size={14} />} onClick={reset}>Clear</Button>
                {sample && <Button small icon={<Wand2 size={14} />} onClick={autoSample}>Auto-place sample</Button>}
              </div>
              <div className="text-sm text-amber-400">{stepHint}</div>
              <div ref={wrapRef} className="relative w-full select-none" style={{ height: cssH }}>
                <canvas ref={canvasRef} style={{ width: cssW, height: cssH, touchAction: 'none', cursor: panMode ? 'grab' : 'crosshair' }} className="rounded-lg border border-ink-700"
                  onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel} onContextMenu={(e) => e.preventDefault()} />
                {loupe && (
                  <canvas ref={loupeRef} className="absolute pointer-events-none rounded-full border-2 border-amber-500 shadow-2xl"
                    style={{ width: 150, height: 150, left: Math.min(Math.max(loupe.sx - 75, 0), cssW - 150), top: loupe.sy - 190 < 0 ? loupe.sy + 40 : loupe.sy - 190 }} />
                )}
              </div>
              {selected && (
                <div className="flex items-center gap-2 flex-wrap text-sm">
                  <span className="text-ink-400">Nudge selected point:</span>
                  <Button small aria-label="Nudge left" icon={<ArrowLeft size={14} />} onClick={() => nudge(-1, 0)} />
                  <Button small aria-label="Nudge up" icon={<ArrowUp size={14} />} onClick={() => nudge(0, -1)} />
                  <Button small aria-label="Nudge down" icon={<ArrowDown size={14} />} onClick={() => nudge(0, 1)} />
                  <Button small aria-label="Nudge right" icon={<ArrowRight size={14} />} onClick={() => nudge(1, 0)} />
                  {selected.set === 'shots' && <>
                    <Button small onClick={() => setExcluded(excluded.includes(selected.i) ? excluded.filter((x) => x !== selected.i) : [...excluded, selected.i])}>{excluded.includes(selected.i) ? 'Include shot' : 'Mark as flier'}</Button>
                    <Button small variant="danger" icon={<Trash2 size={14} />} onClick={() => { setShots(shots.filter((_, j) => j !== selected.i)); setExcluded(excluded.filter((x) => x !== selected.i).map((x) => (x > selected.i ? x - 1 : x))); setSelected(null); }}>Delete</Button>
                  </>}
                </div>
              )}
            </div>
          )}
        </Card>
      </div>
      <div className="flex flex-col gap-3">
        <Card title="Session">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Shooting distance"><NumberInput value={distanceIn} min={0.01} unit={distanceField.unit(units)} toDisplay={(v) => distanceField.toDisplay(v, units)} fromDisplay={(v) => distanceField.fromDisplay(v, units)} onChange={(v) => v && setDistance(v)} /></Field>
            <Field label="Sight used"><select value={sightId} onChange={(e) => setSightId(e.target.value)}>{active.sights.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
            <Field label="Ammo"><input value={ammoRec?.name ?? ''} readOnly /></Field>
            <Field label="Ammo lot"><input value={lot} onChange={(e) => setLot(e.target.value)} /></Field>
          </div>
        </Card>
        <Card title="Calibration">
          <div className="flex flex-col gap-3">
            <Segmented ariaLabel="Calibration method" value={method} onChange={(m) => { setMethod(m); setCal([]); setStep('cal'); }} options={[{ value: 'fiducial', label: 'ZeroKit target' }, { value: 'rect', label: 'Known rectangle' }, { value: 'two', label: '2 points' }]} />
            {method === 'fiducial' && (
              <>
                <Segmented ariaLabel="Page size" value={pageSize} onChange={setPageSize} options={[{ value: 'letter', label: 'Letter' }, { value: 'a4', label: 'A4' }]} />
                <p className="text-xs text-ink-400">Tap the four black corner markers A, B, C, D in order (the white center dot). {getPrintScale(pageSize) ? `Correcting for your measured print scale.` : 'Print scale not verified; assuming 100%.'}</p>
              </>
            )}
            {method === 'rect' && (
              <div className="grid grid-cols-2 gap-2">
                <Field label="Width"><NumberInput value={rectIn.w} min={0.1} unit={offsetField.unit(units)} toDisplay={(v) => offsetField.toDisplay(v, units)} fromDisplay={(v) => offsetField.fromDisplay(v, units)} onChange={(v) => v && setRectIn({ ...rectIn, w: v })} /></Field>
                <Field label="Height"><NumberInput value={rectIn.h} min={0.1} unit={offsetField.unit(units)} toDisplay={(v) => offsetField.toDisplay(v, units)} fromDisplay={(v) => offsetField.fromDisplay(v, units)} onChange={(v) => v && setRectIn({ ...rectIn, h: v })} /></Field>
                {(rectIn.w < 4 || rectIn.h < 4) && <div className="col-span-2"><Banner tone="warn">A rectangle smaller than 4 in per side gives less accurate results. Use the largest known rectangle on the target.</Banner></div>}
              </div>
            )}
            {method === 'two' && (
              <>
                <Field label="Distance between the two points"><NumberInput value={twoIn} min={0.01} unit={offsetField.unit(units)} toDisplay={(v) => offsetField.toDisplay(v, units)} fromDisplay={(v) => offsetField.fromDisplay(v, units)} onChange={(v) => v && setTwoIn(v)} /></Field>
                <Banner tone="warn">Two-point scale is only accurate if the photo was taken square to the target. Prefer 4-point calibration.</Banner>
              </>
            )}
            {calError && <Banner tone="danger">{calError}</Banner>}
            {H && method === 'fiducial' && (
              <div className="text-sm">
                <Button small onClick={() => { setCheckBar([]); setCheckingBar(true); }}>Check with the 4.00 in bar</Button>
                {barLen != null && <span className={`ml-2 num ${Math.abs(barLen - 4) / 4 > 0.01 ? 'text-danger' : 'text-ok'}`}>measured {fmt(barLen)}</span>}
              </div>
            )}
          </div>
        </Card>
        <Card title="Results">
          {!H ? <p className="text-sm text-ink-400">Calibrate first.</p> : !poaIn ? <p className="text-sm text-ink-400">Tap your point of aim.</p> : !stats ? <p className="text-sm text-ink-400">Tap each bullet hole.</p> : (
            <div className="flex flex-col gap-3 text-sm">
              <table className="w-full num"><tbody>
                <tr><td className="text-ink-400 py-0.5">Shots counted</td><td>{stats.n}{excluded.length ? ` (${excluded.length} flier${excluded.length > 1 ? 's' : ''} excluded)` : ''}</td></tr>
                <tr><td className="text-ink-400 py-0.5">MPI from aim</td><td>{fmt(Math.abs(stats.mpi.y - poaIn.y))} {stats.mpi.y < poaIn.y ? 'low' : 'high'}, {fmt(Math.abs(stats.mpi.x - poaIn.x))} {stats.mpi.x < poaIn.x ? 'left' : 'right'}</td></tr>
                <tr><td className="text-ink-400 py-0.5">Extreme spread</td><td>{fmt(stats.extremeSpreadIn)} c-c · {fmt(stats.extremeSpreadIn + bulletD)} edge · {offsetToUnits(stats.extremeSpreadIn, distanceIn, 'MOA').toFixed(1)} MOA</td></tr>
                <tr><td className="text-ink-400 py-0.5">Mean radius</td><td>{fmt(stats.meanRadiusIn)} · {offsetToUnits(stats.meanRadiusIn, distanceIn, 'MOA').toFixed(1)} MOA</td></tr>
                <tr><td className="text-ink-400 py-0.5">Group size</td><td>{fmt(stats.widthIn)} wide × {fmt(stats.heightIn)} tall</td></tr>
              </tbody></table>
              {stats.n < 3 && <Banner tone="warn">Fewer than 3 shots: the correction is less reliable.</Banner>}
              {stats.extremeSpreadIn > 4 * (distanceIn / 360) && <Banner tone="warn">Large group for this distance. Fix the rest or grip before adjusting the sight.</Banner>}
              <div className="bg-ink-900 border border-amber-500/50 rounded-lg p-3 flex flex-col gap-1">
                <div className="text-xs uppercase tracking-wider text-amber-400">Adjust</div>
                {corrText.map((t) => <div key={t} className="font-semibold">{t}</div>)}
              </div>
              <div className="flex gap-2 flex-wrap">
                <Button variant="primary" icon={<Save size={16} />} onClick={saveGroup} disabled={!!saved}>{saved ? 'Saved to log' : 'Save group to zero log'}</Button>
                {saved && <Button icon={<Repeat size={16} />} onClick={confirmationGroup}>Fire confirmation group</Button>}
              </div>
              {confirmOf && !saved && <p className="text-xs text-ink-400">This group will be saved as a confirmation of the previous one.</p>}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
