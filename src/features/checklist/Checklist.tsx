import { useEffect, useState } from 'react';
import { EyeOff, Plus, RotateCcw, X } from 'lucide-react';
import { useApp, ls } from '../../state';
import { Banner, Button } from '../../ui/kit';
import { defaultItems, PHASES, type CheckItem, type CustomItems } from './items';
import { getPrintScales } from '../targets/printScale';

interface Saved { ticks: Record<string, boolean>; custom: CustomItems }

export function ChecklistDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { active, user, units } = useApp();
  const key = `zk:check:${user.id}:${active?.id}`;
  const [st, setSt] = useState<Saved>(() => ls.get<Saved>(key, { ticks: {}, custom: { added: [], hidden: [] } }));
  const [adding, setAdding] = useState<{ phase: 1 | 2 | 3; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  useEffect(() => { setSt(ls.get<Saved>(key, { ticks: {}, custom: { added: [], hidden: [] } })); }, [key, open]);
  const save = (n: Saved) => { setSt(n); ls.set(key, n); };
  if (!active) return null;
  const printOk = Object.values(getPrintScales()).some((s) => s?.ok);
  const zeroToday = active.lastZero?.date === new Date().toISOString().slice(0, 10);
  const items: CheckItem[] = [...defaultItems(active, units), ...st.custom.added].filter((i) => !st.custom.hidden.includes(i.id));
  const ticked = (i: CheckItem) => !!st.ticks[i.id] || (i.auto === 'printVerified' && printOk) || (i.auto === 'zeroSavedToday' && zeroToday);
  const phase3Started = items.some((i) => i.phase === 3 && ticked(i));
  const removeItem = items.find((i) => i.id === 'p2-remove');
  const blocking = phase3Started && removeItem && !ticked(removeItem);
  return (
    <>
      {open && <div className="fixed inset-0 bg-black/50 z-30 lg:hidden" onClick={onClose} />}
      <aside aria-label="Range & Zero Checklist" className={`fixed top-0 right-0 bottom-0 z-40 w-full sm:w-[420px] bg-ink-850 border-l border-ink-700 shadow-2xl transition-transform ${open ? 'translate-x-0' : 'translate-x-full'} flex flex-col`}>
        <div className="flex items-center justify-between p-4 border-b border-ink-700">
          <div><h2 className="font-semibold">Range &amp; Zero Checklist</h2><p className="text-xs text-ink-400 truncate">{active.name}</p></div>
          <div className="flex gap-1">
            <Button small variant="ghost" icon={<RotateCcw size={16} />} onClick={() => setConfirmReset(true)}>Reset</Button>
            <Button small variant="ghost" aria-label="Close checklist" icon={<X size={18} />} onClick={onClose} />
          </div>
        </div>
        <div className="flex-1 overflow-auto p-4 flex flex-col gap-5">
          {confirmReset && <Banner tone="warn" action={<div className="flex gap-1"><Button small onClick={() => setConfirmReset(false)}>No</Button><Button small variant="danger" onClick={() => { save({ ...st, ticks: {} }); setConfirmReset(false); }}>Reset</Button></div>}>Clear all ticks for this profile?</Banner>}
          {blocking && <Banner tone="danger"><b>STOP.</b> Remove the laser bore sighter from the muzzle before handling live ammo, then tick that item.</Banner>}
          {([1, 2, 3] as const).map((ph) => {
            const list = items.filter((i) => i.phase === ph);
            const done = list.filter(ticked).length;
            return (
              <section key={ph}>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-ink-300">{PHASES[ph]}</h3>
                  <span className="text-xs num text-ink-400">{done}/{list.length}</span>
                </div>
                <div className="h-1 bg-ink-700 rounded mb-2"><div className="h-1 bg-amber-500 rounded" style={{ width: `${list.length ? (done / list.length) * 100 : 0}%` }} /></div>
                <ul className="flex flex-col gap-1">
                  {list.map((i) => (
                    <li key={i.id} className={`flex items-start gap-3 p-2 rounded-md ${i.critical ? 'bg-danger/10 border border-danger/40' : 'hover:bg-ink-800'}`}>
                      <input type="checkbox" className="mt-0.5 shrink-0" checked={ticked(i)} onChange={(e) => save({ ...st, ticks: { ...st.ticks, [i.id]: e.target.checked } })} aria-label={i.text} />
                      <span className={`text-sm flex-1 ${i.critical ? 'text-danger font-semibold' : ''} ${ticked(i) ? 'opacity-60' : ''}`}>{i.text}{i.auto && ((i.auto === 'printVerified' && printOk) || (i.auto === 'zeroSavedToday' && zeroToday)) ? <span className="text-xs text-ok"> (auto)</span> : null}</span>
                      <button className="text-ink-400 hover:text-ink-100 p-1" aria-label="Hide item" onClick={() => save(i.id.startsWith('c-') ? { ...st, custom: { ...st.custom, added: st.custom.added.filter((x) => x.id !== i.id) } } : { ...st, custom: { ...st.custom, hidden: [...st.custom.hidden, i.id] } })}><EyeOff size={14} /></button>
                    </li>
                  ))}
                </ul>
                {adding?.phase === ph ? (
                  <form className="flex gap-2 mt-2" onSubmit={(e) => { e.preventDefault(); if (adding.text.trim()) save({ ...st, custom: { ...st.custom, added: [...st.custom.added, { id: `c-${Date.now()}`, phase: ph, text: adding.text.trim() }] } }); setAdding(null); }}>
                    <input autoFocus className="flex-1" value={adding.text} onChange={(e) => setAdding({ phase: ph, text: e.target.value })} placeholder="New item" />
                    <Button small type="submit">Add</Button>
                  </form>
                ) : <Button small variant="ghost" className="mt-1" icon={<Plus size={14} />} onClick={() => setAdding({ phase: ph, text: '' })}>Add item</Button>}
              </section>
            );
          })}
          {st.custom.hidden.length > 0 && <Button small variant="ghost" onClick={() => save({ ...st, custom: { ...st.custom, hidden: [] } })}>Show {st.custom.hidden.length} hidden default item(s)</Button>}
          <p className="text-xs text-ink-400">Print this checklist with a target from the Targets tab (page 2 or bottom of page).</p>
        </div>
      </aside>
    </>
  );
}
