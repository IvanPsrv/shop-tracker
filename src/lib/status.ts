import { type Settings, goal } from './model';
import type { GoalRow, MonthStats } from './calc';

/** Ampel für den Zielstatus */
export type Ampel = 'green' | 'yellow' | 'red';
export const AMPEL_TEXT: Record<Ampel, string> = { green: 'im Plan', yellow: 'knapp', red: 'Rückstand' };

/**
 * Ist-Stand gegenüber dem Soll-Stand.
 * grün = Ziel erreicht oder mindestens im Soll · gelb = knapp dahinter (innerhalb der Toleranz) · rot = deutlich dahinter.
 * Toleranz: `abs` Stück oder `rel` vom Soll – je nachdem, was größer ist.
 */
export function ampelFor(ist: number, soll: number, ziel: number, tol = { abs: 1, rel: 0.15 }): Ampel {
  if (ziel > 0 && ist >= ziel) return 'green';
  const gap = soll - ist;
  if (gap <= 1e-9) return 'green';
  return gap <= Math.max(tol.abs, soll * tol.rel) ? 'yellow' : 'red';
}

/** Monatsziel (Tickets oder Kategorie) gegenüber dem Soll nach vergangenen Arbeitstagen */
export const ampelGoal = (r: Pick<GoalRow, 'ist' | 'soll' | 'ziel'>) => ampelFor(r.ist, r.soll, r.ziel);

/**
 * Provision brutto: grün = auf Kurs zum Ziel (bzw. Ziel erreicht) · gelb = auf Kurs zum Minimum (bzw. Minimum erreicht) ·
 * rot = unter dem Minimum-Kurs. Ohne Provisionsziele: null.
 */
export function ampelProv(m: Pick<MonthStats, 'prov' | 'plan'>, s: Pick<Settings, 'goals'>): Ampel | null {
  const min = goal(s.goals, 'provMin'), max = goal(s.goals, 'provMax');
  const top = Math.max(min, max);
  if (top <= 0) return null;
  const f = m.plan.fraction, p = m.prov;
  if (p >= top || p >= top * f) return 'green';
  const low = min > 0 && min < top ? min : 0;
  if (low > 0) return p >= low || p >= low * f ? 'yellow' : 'red';
  // nur ein Provisionsziel: gelb = knapp unter dem Soll
  return ampelFor(p, top * f, top, { abs: 0, rel: 0.15 });
}

const toMin = (t: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
/** Ohne erfasste Schichtzeiten wird mit 10–19 Uhr gerechnet */
export const DEFAULT_SHIFT = { start: '10:00', end: '19:00' };

/** Anteil der Schicht, der um `now` vorbei ist (0 … 1) */
export function shiftProgress(now: Date, start = '', end = ''): number {
  const a = toMin(start) ?? toMin(DEFAULT_SHIFT.start)!, b = toMin(end) ?? toMin(DEFAULT_SHIFT.end)!;
  const x = now.getHours() * 60 + now.getMinutes();
  if (b <= a) return x >= a ? 1 : 0;
  return Math.min(1, Math.max(0, (x - a) / (b - a)));
}

/**
 * Tagesstand: Tickets heute gegenüber dem Tagesziel, gemessen an der Tageszeit (Kundenstrom ist nicht gleichmäßig,
 * deshalb großzügige Toleranz: 2 Tickets bzw. 40 %). null = heute kein Ticket-Tagesziel.
 */
export function ampelToday(have: number, need: number | null, progress: number): Ampel | null {
  if (need === null) return null;
  if (need <= 0) return 'green';
  return ampelFor(have, need * progress, need, { abs: 2, rel: 0.4 });
}

/** Beschriftung der Provisions-Ampel (bei Minimum + Ziel: welcher Kurs gehalten wird) */
export function provAmpelText(a: Ampel, s: Pick<Settings, 'goals'>): string {
  const min = goal(s.goals, 'provMin'), max = goal(s.goals, 'provMax');
  if (!(min > 0 && max > min)) return AMPEL_TEXT[a];
  return a === 'green' ? 'Kurs Ziel' : a === 'yellow' ? 'Kurs Minimum' : 'unter Minimum';
}
