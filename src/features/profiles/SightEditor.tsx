import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import type { Axis, Power, Sight } from '../../data/types';
import { offsetField, type UnitSystem } from '../../core/units';
import { Button, Field, NumberInput, Segmented } from '../../ui/kit';

function AxisEditor<D extends string>({ label, axis, onChange, dirs }: { label: string; axis: Axis<D>; onChange: (a: Axis<D>) => void; dirs: [D, D] }) {
  const setKind = (k: Axis<D>['kind']) => {
    if (k === 'none') onChange({ kind: 'none' });
    else if (k === 'clicks') onChange({ kind: 'clicks', unit: axis.kind === 'none' ? 'MOA' : axis.unit, clickValue: axis.kind === 'clicks' ? axis.clickValue : 1, cwMoves: axis.kind === 'none' ? dirs[0] : axis.cwMoves });
    else onChange({ kind: 'setScrew', unit: axis.kind === 'none' ? 'MOA' : axis.unit, perFullTurn: axis.kind === 'setScrew' ? axis.perFullTurn : null, cwMoves: axis.kind === 'none' ? dirs[0] : axis.cwMoves });
  };
  return (
    <div className="border border-ink-700 rounded-lg p-3 flex flex-col gap-2">
      <div className="text-sm font-medium">{label}</div>
      <Segmented ariaLabel={`${label} adjuster type`} value={axis.kind} onChange={setKind} options={[{ value: 'clicks', label: 'Clicks' }, { value: 'setScrew', label: 'Set screw' }, { value: 'none', label: 'Fixed' }]} />
      {axis.kind !== 'none' && (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Unit"><Segmented value={axis.unit} onChange={(u) => onChange({ ...axis, unit: u })} options={[{ value: 'MOA', label: 'MOA' }, { value: 'MIL', label: 'MIL' }]} /></Field>
          {axis.kind === 'clicks' ? (
            <Field label="Per click"><NumberInput value={axis.clickValue} min={0.0001} unit={axis.unit} onChange={(v) => v && onChange({ ...axis, clickValue: v })} /></Field>
          ) : (
            <Field label="Per full turn" hint="Blank = not calibrated yet"><NumberInput allowNull value={axis.perFullTurn} min={0.0001} unit={axis.unit} onChange={(v) => onChange({ ...axis, perFullTurn: v })} /></Field>
          )}
          <Field label="Clockwise moves impact">
            <Segmented value={axis.cwMoves} onChange={(d) => onChange({ ...axis, cwMoves: d })} options={dirs.map((d) => ({ value: d, label: d.toUpperCase() }))} />
          </Field>
        </div>
      )}
    </div>
  );
}

function PowerEditor({ power, onChange }: { power: Power; onChange: (p: Power) => void }) {
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="flex flex-col gap-2">
      <Segmented ariaLabel="Power" value={power.type} onChange={(t) => onChange(t === 'none' ? { type: 'none' } : t === 'replaceable' ? { type: 'replaceable', model: 'CR2032', installedAt: today, replaceEveryDays: 365 } : { type: 'rechargeable', lastChargedAt: today, chargeEveryDays: 30 })}
        options={[{ value: 'replaceable', label: 'Battery' }, { value: 'rechargeable', label: 'Rechargeable' }, { value: 'none', label: 'None' }]} />
      {power.type === 'replaceable' && (
        <div className="grid grid-cols-3 gap-2">
          <Field label="Battery"><input value={power.model} onChange={(e) => onChange({ ...power, model: e.target.value })} /></Field>
          <Field label="Installed"><input type="date" value={power.installedAt} onChange={(e) => onChange({ ...power, installedAt: e.target.value })} /></Field>
          <Field label="Replace every"><NumberInput value={power.replaceEveryDays} min={1} digits={0} unit="days" onChange={(v) => v && onChange({ ...power, replaceEveryDays: Math.round(v) })} /></Field>
        </div>
      )}
      {power.type === 'rechargeable' && (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Last charged"><input type="date" value={power.lastChargedAt} onChange={(e) => onChange({ ...power, lastChargedAt: e.target.value })} /></Field>
          <Field label="Charge every"><NumberInput value={power.chargeEveryDays} min={1} digits={0} unit="days" onChange={(v) => v && onChange({ ...power, chargeEveryDays: Math.round(v) })} /></Field>
        </div>
      )}
    </div>
  );
}

/** Signed offset input with a direction picker, stored as signed inches. */
function SignedOffset({ label, value, onChange, units, pos, neg }: { label: string; value: number; onChange: (v: number) => void; units: UnitSystem; pos: string; neg: string }) {
  const dir = value < 0 ? 'neg' : 'pos';
  return (
    <Field label={label}>
      <div className="flex gap-2 items-center">
        <div className="flex-1"><NumberInput value={Math.abs(value)} min={0} unit={offsetField.unit(units)} toDisplay={(v) => offsetField.toDisplay(v, units)} fromDisplay={(v) => offsetField.fromDisplay(v, units)} onChange={(v) => onChange((v ?? 0) * (dir === 'neg' ? -1 : 1))} /></div>
        <Segmented value={dir} onChange={(d) => onChange(Math.abs(value) * (d === 'neg' ? -1 : 1))} options={[{ value: 'pos', label: pos }, { value: 'neg', label: neg }]} />
      </div>
    </Field>
  );
}

export function SightEditor({ sight, onChange, onRemove, onMove, units, canUp, canDown, onMakePrimary }: {
  sight: Sight; onChange: (s: Sight) => void; onRemove: () => void; onMove: (d: -1 | 1) => void; units: UnitSystem; canUp: boolean; canDown: boolean; onMakePrimary: () => void;
}) {
  return (
    <div className="bg-ink-900 border border-ink-700 rounded-xl p-3 flex flex-col gap-3">
      <div className="flex items-center gap-2 flex-wrap">
        <span className={`text-xs px-2 py-1 rounded ${sight.kind === 'optic' ? 'bg-amber-500/15 text-amber-400' : 'bg-danger/15 text-danger'}`}>{sight.kind.toUpperCase()}</span>
        <input aria-label="Sight name" className="flex-1 min-w-[140px]" value={sight.name} onChange={(e) => onChange({ ...sight, name: e.target.value })} />
        <Button small variant="ghost" aria-label="Move up" disabled={!canUp} onClick={() => onMove(-1)} icon={<ArrowUp size={16} />} />
        <Button small variant="ghost" aria-label="Move down" disabled={!canDown} onClick={() => onMove(1)} icon={<ArrowDown size={16} />} />
        <Button small variant="danger" aria-label="Remove sight" onClick={onRemove} icon={<Trash2 size={16} />} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Model (optional)"><input value={sight.model ?? ''} onChange={(e) => onChange({ ...sight, model: e.target.value })} /></Field>
        {sight.kind === 'optic' ? (
          <Field label="Primary optic" hint="Reference for the trajectory chart"><label className="flex items-center gap-2 min-h-[44px]"><input type="checkbox" checked={!!sight.isPrimary} onChange={() => onMakePrimary()} /> {sight.isPrimary ? 'Primary' : 'Make primary'}</label></Field>
        ) : (
          <Field label="Laser alignment"><Segmented value={sight.laserMode ?? 'convergent'} onChange={(m) => onChange({ ...sight, laserMode: m })} options={[{ value: 'convergent', label: 'Convergent' }, { value: 'parallel', label: 'Parallel' }]} /></Field>
        )}
        <SignedOffset label="Height from bore centerline" value={sight.offsetUpIn} units={units} pos="Above" neg="Below" onChange={(v) => onChange({ ...sight, offsetUpIn: v })} />
        <SignedOffset label="Side offset from bore" value={sight.offsetRightIn} units={units} pos="Right" neg="Left" onChange={(v) => onChange({ ...sight, offsetRightIn: v })} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <AxisEditor label="Elevation" axis={sight.elevation} dirs={['up', 'down']} onChange={(a) => onChange({ ...sight, elevation: a })} />
        <AxisEditor label="Windage" axis={sight.windage} dirs={['right', 'left']} onChange={(a) => onChange({ ...sight, windage: a })} />
      </div>
      <Field label="Power"><PowerEditor power={sight.power} onChange={(p) => onChange({ ...sight, power: p })} /></Field>
      <p className="text-xs text-ink-400">Measure offsets with calipers from the center of the barrel to the center of the optic window or laser aperture. Check click values and arrow directions in the manual.</p>
    </div>
  );
}
