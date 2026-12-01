import type { Profile } from '../../data/types';
import { formatDistance, type UnitSystem } from '../../core/units';

export interface CheckItem { id: string; phase: 1 | 2 | 3; text: string; critical?: boolean; auto?: 'printVerified' | 'zeroSavedToday' }
export const PHASES: Record<1 | 2 | 3, string> = { 1: 'Phase 1: Bench & Safety Prep', 2: 'Phase 2: Laser Bore-Sighting (Indoor)', 3: 'Phase 3: Live-Fire Confirmation (At Range)' };

/** Default checklist, filled with the profile's own values and one adjust item per sight. */
export function defaultItems(p: Profile, units: UnitSystem): CheckItem[] {
  const torque = p.setup.mountTorqueInLb ? `${p.setup.mountTorqueInLb} in-lb` : 'the maker\'s spec';
  const items: CheckItem[] = [
    { id: 'p1-clear', phase: 1, text: 'Remove magazine, lock slide/bolt back, visually & physically verify empty chamber', critical: true },
    { id: 'p1-torque', phase: 1, text: `Confirm optic mounting screws torqued to spec (${torque}) with witness marks applied` },
    { id: 'p1-clamp', phase: 1, text: 'Confirm rail light/laser clamp is tight with zero play' },
    { id: 'p1-print', phase: 1, text: 'Verify printed target calibration bars with a physical ruler (100% print scale)', auto: 'printVerified' },
    { id: 'p2-insert', phase: 2, text: `Insert bore sighter with snug caliber adapter (${p.setup.boreSighterAdapter || p.firearm.caliber || 'correct caliber'})` },
    { id: 'p2-runout', phase: 2, text: 'Runout check: rotate bore sighter 90° and 180° in the barrel; the dot must not draw a circle (re-seat if it shifts)' },
    { id: 'p2-rest', phase: 2, text: 'Place firearm on sandbag/rest and aim the bore laser dead-center on the BORE LASER mark' },
    ...p.sights.map((s) => ({ id: `p2-adj-${s.id}`, phase: 2 as const, text: `Adjust ${s.name} onto its ${s.name.toUpperCase()} mark` })),
    { id: 'p2-remove', phase: 2, text: 'CRITICAL: Remove laser bore sighter from the muzzle before handling live ammo', critical: true },
    { id: 'p3-set', phase: 3, text: `Set target at desired zero distance (${formatDistance(p.setup.zeroDistanceIn, units)})` },
    { id: 'p3-group', phase: 3, text: 'Fire a slow, rested 3-to-5 round group using primary carry/duty ammo' },
    { id: 'p3-photo', phase: 3, text: 'Snap target photo & run the Shot Group Analyzer for exact adjustments' },
    { id: 'p3-confirm', phase: 3, text: 'Fire a 3-round confirmation group to verify dead-center zero' },
    { id: 'p3-record', phase: 3, text: 'Record zero date & ammo lot in the profile log', auto: 'zeroSavedToday' },
  ];
  return items;
}

export interface CustomItems { added: CheckItem[]; hidden: string[] }

export function checklistLines(p: Profile, units: UnitSystem, custom: CustomItems): string[] {
  const all = [...defaultItems(p, units), ...custom.added].filter((i) => !custom.hidden.includes(i.id));
  const out: string[] = [];
  for (const ph of [1, 2, 3] as const) {
    out.push(`# ${PHASES[ph]}`);
    for (const i of all.filter((x) => x.phase === ph)) out.push(`${i.critical ? '! ' : ''}${i.text}`);
  }
  return out;
}
