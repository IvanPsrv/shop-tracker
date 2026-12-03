import { type Day, type DayMap, type Settings, catCount, findCat, liveDay } from './model';
import { addDays, isWorkday } from './dates';
import { dayProv, dayTargets, monthStats, tickets } from './calc';

/** Einstellungen für den Abrechnungszeitraum `ym` bzw. Zeitraum eines Tages */
export interface Ctx { sFor: (ym: string) => Settings; period: (k: string) => string }
const sDay = (c: Ctx, k: string) => c.sFor(c.period(k));

/** Ticket-Tagesziel (null = kein Ticketziel oder kein Arbeitstag) */
export function ticketTarget(k: string, days: DayMap, s: Settings): number | null {
  return dayTargets(k, days, s)?.find((t) => t.key === 'tickets')?.target ?? null;
}

export type DayResult = 'hit' | 'miss' | 'skip';
/**
 * Hat der Tag sein Ticket-Tagesziel erreicht? Nicht erfasste Tage, freie Tage, Sonn- und Feiertage sind neutral („skip“) –
 * so bricht die Serie nicht, nur weil du nicht im Shop warst.
 */
export function dayResult(k: string, days: DayMap, s: Settings): DayResult {
  if (!isWorkday(k, s.sat, s.state)) return 'skip';
  const d = liveDay(days[k]);
  if (!d || d.frei) return 'skip';
  const n = tickets(d, s);
  const t = ticketTarget(k, days, s);
  return n >= Math.max(1, t ?? 1) ? 'hit' : 'miss';
}

export interface StreakInfo {
  /** Arbeitstage in Folge mit erreichtem Tagesziel (inkl. heute, falls schon geschafft) */
  current: number;
  /** heute schon geschafft? */
  todayDone: boolean;
  /** beste Serie bisher */
  best: number;
}

const MAX_BACK = 400;

export function streak(days: DayMap, c: Ctx, today: string): StreakInfo {
  const keys = Object.keys(days).filter((k) => k <= today && liveDay(days[k])).sort();
  const todayDone = dayResult(today, days, sDay(c, today)) === 'hit';
  let current = todayDone ? 1 : 0;
  for (let i = 1; i <= MAX_BACK; i++) {
    const k = addDays(today, -i);
    if (keys.length && k < keys[0]) break;
    const r = dayResult(k, days, sDay(c, k));
    if (r === 'miss') break;
    if (r === 'hit') current++;
  }
  let best = 0, run = 0;
  for (const k of keys) {
    if (k === today && !todayDone) continue;
    const r = dayResult(k, days, sDay(c, k));
    if (r === 'hit') best = Math.max(best, ++run);
    else if (r === 'miss') run = 0;
  }
  return { current, todayDone, best: Math.max(best, current) };
}

export interface Records {
  dayTickets: { k: string; n: number } | null;
  dayProv: { k: string; v: number } | null;
  monthProv: { ym: string; v: number } | null;
}

export function records(days: DayMap, c: Ctx, today: string, exclude?: string): Records {
  const out: Records = { dayTickets: null, dayProv: null, monthProv: null };
  const periods = new Set<string>();
  for (const [k, r] of Object.entries(days)) {
    const d = liveDay(r);
    if (!d || d.frei || k === exclude) continue;
    const s = sDay(c, k);
    periods.add(c.period(k));
    const n = tickets(d, s), v = dayProv(d, s);
    if (n > 0 && (!out.dayTickets || n > out.dayTickets.n)) out.dayTickets = { k, n };
    if (v > 0 && (!out.dayProv || v > out.dayProv.v)) out.dayProv = { k, v };
  }
  for (const ym of periods) {
    const v = monthStats(ym, days, c.sFor(ym), today).prov;
    if (v > 0 && (!out.monthProv || v > out.monthProv.v)) out.monthProv = { ym, v };
  }
  return out;
}

export interface Celebration {
  kind: 'push' | 'provMax' | 'provMin' | 'goal' | 'record' | 'perfect' | 'day';
  title: string;
  text: string;
  big: boolean;
}

const PRIORITY: Celebration['kind'][] = ['push', 'provMax', 'provMin', 'goal', 'record', 'perfect', 'day'];

/** Welche Meilensteine hat die Änderung an Tag `k` gerade ausgelöst? Wichtigster zuerst. */
export function celebrations(before: DayMap, after: DayMap, k: string, c: Ctx, today: string): Celebration[] {
  const s = sDay(c, k);
  const ym = c.period(k);
  const out: Celebration[] = [];
  const d0 = liveDay(before[k]), d1 = liveDay(after[k]);
  if (!d1 || d1.frei) return out;

  // Tagesziel (Ziel ist über den Tag fix: berechnet aus dem Stand vor diesem Tag)
  const targets = dayTargets(k, after, s);
  if (targets) {
    const t = targets.find((x) => x.key === 'tickets');
    const n0 = d0 ? tickets(d0, s) : 0, n1 = tickets(d1, s);
    if (t && t.target > 0 && n0 < t.target && n1 >= t.target) {
      out.push({ kind: 'day', title: 'Tagesziel geknackt!', text: `${n1} Tickets heute. Alles ab jetzt ist Vorsprung.`, big: false });
    }
  }

  const m0 = monthStats(ym, before, s, today), m1 = monthStats(ym, after, s, today);
  if (m1.push?.unlocked && !m0.push?.unlocked) {
    out.push({ kind: 'push', title: 'PUSH freigeschaltet!', text: 'Alle Ziele erreicht. Ab jetzt zählt jeder Abschluss mit PUSH-Provision.', big: true });
  }
  const min = s.goals.provMin ?? 0, max = s.goals.provMax ?? 0;
  if (max > 0 && m0.prov < max && m1.prov >= max) out.push({ kind: 'provMax', title: 'Provisionsziel erreicht!', text: `${Math.round(m1.prov)} € in diesem Monat. Wahnsinn.`, big: true });
  else if (min > 0 && m0.prov < min && m1.prov >= min) out.push({ kind: 'provMin', title: 'Minimum geknackt!', text: `${Math.round(m1.prov)} € – jetzt Richtung Ziel.`, big: true });
  for (const g1 of m1.goals) {
    if (g1.key === 'tickets' && g1.ist < g1.ziel) continue;
    const g0 = m0.goals.find((g) => g.key === g1.key);
    if (g0 && g0.ist < g0.ziel && g1.ist >= g1.ziel) {
      out.push({ kind: 'goal', title: `Monatsziel ${g1.label} erreicht!`, text: `${g1.ist} von ${g1.ziel}. Abgehakt ✓`, big: true });
    }
  }

  // Neuer Tagesrekord (erst ab ein paar erfassten Tagen sinnvoll)
  const rec = records(before, c, today, k).dayTickets;
  const history = Object.keys(before).filter((x) => x !== k && liveDay(before[x])).length;
  const n0 = d0 ? tickets(d0, s) : 0, n1 = tickets(d1, s);
  if (rec && history >= 5 && n0 <= rec.n && n1 > rec.n) {
    out.push({ kind: 'record', title: 'Neuer Tagesrekord!', text: `${n1} Tickets an einem Tag – so viele wie noch nie.`, big: true });
  }

  // Alle Tagesziele (nicht nur Tickets) komplett
  if (targets && targets.length > 1) {
    const done = (dd: Day | undefined) => !!dd && targets.every((t) => actualFor(t.key, dd, s) >= t.target);
    if (!done(d0) && done(d1)) out.push({ kind: 'perfect', title: 'Perfekter Tag!', text: 'Alle Tagesziele erfüllt.', big: true });
  }
  return out.sort((a, b) => PRIORITY.indexOf(a.kind) - PRIORITY.indexOf(b.kind));
}

/** Ist-Wert eines Tagesziels */
export function actualFor(key: string, d: Day, s: Settings): number {
  if (key === 'prov') return dayProv(d, s);
  if (key === 'tickets') return tickets(d, s);
  const c = findCat(s, key);
  return c ? catCount(d, c) : d.cnt[key] ?? 0;
}
