import type { MaintenanceEvent, Profile } from '../data/types';

export type ReminderLevel = 'ok' | 'warn' | 'overdue';
export interface Reminder {
  key: string;
  level: ReminderLevel;
  title: string;
  detail: string;
}

const DAY = 86_400_000;
const d = (iso: string) => Date.parse(iso.slice(0, 10) + 'T00:00:00Z');
export function addDays(iso: string, days: number): string {
  return new Date(d(iso) + days * DAY).toISOString().slice(0, 10);
}
export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((d(toIso) - d(fromIso)) / DAY);
}

export function dueStatus(dueIso: string, todayIso: string, warnDays: number): { level: ReminderLevel; days: number } {
  const days = daysBetween(todayIso, dueIso);
  if (days < 0) return { level: 'overdue', days: -days };
  if (days <= warnDays) return { level: 'warn', days };
  return { level: 'ok', days };
}

export function torqueDue(roundCount: number, lastTorqueAtRounds: number, every: number): boolean {
  return roundCount - lastTorqueAtRounds >= every;
}

export function profileReminders(p: Profile, events: MaintenanceEvent[], todayIso: string): Reminder[] {
  const out: Reminder[] = [];
  for (const s of p.sights) {
    if (s.power.type === 'replaceable') {
      const due = addDays(s.power.installedAt, s.power.replaceEveryDays);
      const st = dueStatus(due, todayIso, 30);
      if (st.level !== 'ok')
        out.push({ key: `bat-${p.id}-${s.id}`, level: st.level, title: `${s.name}: replace battery (${s.power.model})`,
          detail: st.level === 'overdue' ? `Overdue by ${st.days} days (due ${due})` : `Due in ${st.days} days (${due})` });
    } else if (s.power.type === 'rechargeable') {
      const due = addDays(s.power.lastChargedAt, s.power.chargeEveryDays);
      const st = dueStatus(due, todayIso, 3);
      if (st.level !== 'ok')
        out.push({ key: `chg-${p.id}-${s.id}`, level: st.level, title: `${s.name}: charge`,
          detail: st.level === 'overdue' ? `Overdue by ${st.days} days` : `Due in ${st.days} days (${due})` });
    }
  }
  const every = p.setup.torqueCheckEveryRounds ?? 500;
  const torques = events.filter((e) => e.kind === 'torque').sort((a, b) => b.date.localeCompare(a.date));
  const remounts = events.filter((e) => e.kind === 'remount').sort((a, b) => b.date.localeCompare(a.date));
  const lastTorqueRounds = torques[0]?.value ?? 0;
  if (torqueDue(p.roundCount, lastTorqueRounds, every))
    out.push({ key: `tq-${p.id}`, level: 'warn', title: 'Torque check due',
      detail: `${p.roundCount - lastTorqueRounds} rounds since last torque check (every ${every})` });
  if (remounts[0] && (!torques[0] || torques[0].date < remounts[0].date))
    out.push({ key: `tqr-${p.id}`, level: 'warn', title: 'Torque check after remount', detail: `Remounted ${remounts[0].date}` });
  if (p.lastZero) {
    if (p.lastZero.ammoId !== p.ammoId || (p.ammoLot && p.lastZero.ammoLot && p.ammoLot !== p.lastZero.ammoLot))
      out.push({ key: `rz-${p.id}`, level: 'warn', title: 'Re-zero suggested', detail: 'Ammo or lot changed since the last zero' });
    if (remounts[0] && remounts[0].date > p.lastZero.date)
      out.push({ key: `rzm-${p.id}`, level: 'warn', title: 'Re-zero suggested', detail: 'Sight remounted since the last zero' });
  } else {
    out.push({ key: `nz-${p.id}`, level: 'warn', title: 'Not zeroed yet', detail: 'No zero recorded for this profile' });
  }
  return out;
}
