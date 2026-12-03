import { type Day, type DayMap, KV_ID, type Settings, VVL_ID, catCount, dayHours, findCat, goal, hasCat, liveDay, pushKey } from './model';
import { type MonthPlan, addDays, dow, isWorkday, periodKeys, periodOf, monthPlan } from './dates';

export const tickets = (d: Day, s: Pick<Settings, 'cats'>) => s.cats.reduce((n, c) => n + (c.ticket ? catCount(d, c) : 0), 0);

/** Schätzung: Anzahl × Provisionssatz */
export const estimateProv = (d: Day, s: Pick<Settings, 'cats' | 'rates'>) => s.cats.reduce((n, c) => n + catCount(d, c) * (s.rates[c.id] ?? 0), 0);

/** Report-Wert, sonst Schätzung */
export const dayProv = (d: Day, s: Pick<Settings, 'cats' | 'rates'>) => (d.prov !== null && d.prov !== undefined ? d.prov : estimateProv(d, s));

export const allChecks = (d: Day, s: Pick<Settings, 'basics'>) => s.basics.every((b) => d.checks[b.id]);
export const checkCount = (d: Day, s: Pick<Settings, 'basics'>) => s.basics.filter((b) => d.checks[b.id]).length;

export const pct = (a: number, b: number) => (b > 0 ? a / b : null);
const ceil1 = (n: number) => Math.ceil(n * 10 - 1e-9) / 10;

export interface Sums { cnt: Record<string, number>; /** pro Tarif-id */ tar: Record<string, number>; anrufe: number; termine: number; vvlplus: number; tickets: number; prov: number }

export function sumDays(keys: string[], days: DayMap, s: Settings): Sums {
  const out: Sums = { cnt: Object.fromEntries(s.cats.map((c) => [c.id, 0])), tar: {}, anrufe: 0, termine: 0, vvlplus: 0, tickets: 0, prov: 0 };
  for (const k of keys) {
    const d = liveDay(days[k]);
    if (!d) continue;
    for (const c of s.cats) {
      out.cnt[c.id] += catCount(d, c);
      for (const t of c.tariffs ?? []) out.tar[t.id] = (out.tar[t.id] ?? 0) + (d.cnt[t.id] ?? 0);
    }
    out.anrufe += d.anrufe; out.termine += d.termine; out.vvlplus += d.vvlplus;
    out.tickets += tickets(d, s);
    out.prov += dayProv(d, s);
  }
  return out;
}
const sumOf = (x: Sums, key: string) => (key === 'tickets' ? x.tickets : x.cnt[key] ?? 0);

/** Zielzeilen: Tickets gesamt + jede Kategorie mit Ziel > 0 */
export function goalDefs(s: Settings): { key: string; label: string }[] {
  return [{ key: 'tickets', label: 'Tickets' }, ...s.cats.map((c) => ({ key: c.id, label: c.label }))].filter((d) => goal(s.goals, d.key) > 0);
}

export interface GoalRow {
  key: string;
  label: string;
  ist: number;
  ziel: number;
  /** Soll-Wert zum heutigen Stand */
  soll: number;
  behind: boolean;
  rest: number;
  perDay: number | null;
  /** Hochrechnung Monatsende (nur aktueller Monat, ab 3 Arbeitstagen) */
  forecast: number | null;
}

export interface MonthStats {
  ym: string;
  plan: MonthPlan;
  sums: Sums;
  prov: number;
  provEstimatedDays: number;
  provSoll: number;
  provBehind: boolean;
  provHint: string;
  provForecast: number | null;
  isCurrent: boolean;
  goals: GoalRow[];
  vvlPlusQuote: number | null;
  vvlPlusTarget: number | null;
  vvlPlusBehind: boolean;
  chain: { anrufe: number; termine: number; kv: number; showRate: number | null; callsPerKv: number | null; kvMissing: number; callsPerDayNeeded: number | null };
  basics: { counted: number; allDone: number; perCheck: Record<string, number> };
  push: PushInfo | null;
  hours: HoursInfo;
  entries: number;
}

export interface HoursInfo {
  /** Summe Netto-Stunden */
  total: number;
  /** Tage mit erfasster Arbeitszeit */
  days: number;
  /** Provision bzw. Tickets der Tage mit Arbeitszeit pro Stunde */
  provPerHour: number | null;
  ticketsPerHour: number | null;
  /** Soll-Stunden pro Arbeitstag laut Vertrag (null = keine Vertragsstunden) */
  perDay: number | null;
  /** Plus-/Minusstunden gegenüber Vertrag, bezogen auf die Tage mit Arbeitszeit */
  saldo: number | null;
}

/** Arbeitstage pro Woche laut Regeln (Mo–Sa bzw. Mo–Fr minus freie Tage) */
export const workdaysPerWeek = (s: Pick<Settings, 'sat' | 'free'>) => Math.max(1, (s.sat ? 6 : 5) - s.free);

export interface PushInfo {
  /** Voraussetzungen: alle Kategorien mit Ziel */
  gates: { key: string; label: string; ist: number; ziel: number; done: boolean }[];
  unlocked: boolean;
  /** PUSH-Sätze pro Kategorie */
  rows: { key: string; label: string; base: number; push: number; units: number; extra: number }[];
  /** zusätzlich verdient (nur wenn freigeschaltet) */
  bonus: number;
  /** Was der PUSH beim heutigen Stand bringen würde, wenn er freigeschaltet wäre */
  potential: number;
}

/** PUSH: erst wenn alle Kategorie-Ziele erreicht sind; dann höherer Satz über dem Ziel bzw. für alle Abschlüsse. */
export function pushInfo(sums: Sums, s: Settings): PushInfo | null {
  const rows0 = s.cats.filter((c) => (s.rates[pushKey(c.id)] ?? 0) > 0);
  if (!rows0.length) return null;
  const gates = s.cats.filter((c) => goal(s.goals, c.id) > 0).map((c) => {
    const ist = sums.cnt[c.id] ?? 0, ziel = goal(s.goals, c.id);
    return { key: c.id, label: c.label, ist, ziel, done: ist >= ziel };
  });
  const unlocked = gates.length > 0 && gates.every((g) => g.done);
  const rows = rows0.map((c) => {
    const ist = sums.cnt[c.id] ?? 0, base = s.rates[c.id] ?? 0, push = s.rates[pushKey(c.id)] ?? 0;
    const units = s.pushMode === 'all' ? ist : Math.max(0, ist - goal(s.goals, c.id));
    return { key: c.id, label: c.label, base, push, units, extra: units * Math.max(0, push - base) };
  });
  const potential = rows.reduce((n, r) => n + r.extra, 0);
  return { gates, unlocked, rows, bonus: unlocked ? potential : 0, potential };
}

export function freiSet(days: DayMap, keys: string[]) {
  const s = new Set<string>();
  for (const k of keys) if (liveDay(days[k])?.frei) s.add(k);
  return s;
}

/** Ist `date` ein Arbeitstag, für den in seiner Woche noch geplante Kapazität frei ist? */
function hasSlot(plan: MonthPlan, date: string, s: Settings, frei: Set<string>) {
  if (!isWorkday(date, s.sat, s.state) || frei.has(date)) return false;
  const w = plan.weeks.find((x) => x.keys.includes(date));
  return !!w && w.planned - w.elapsed > 0;
}

/** Mindestanzahl vergangener Arbeitstage für eine Hochrechnung */
export const FORECAST_MIN_DAYS = 3;

export function monthStats(ym: string, days: DayMap, s: Settings, today: string): MonthStats {
  const keys = periodKeys(ym, s.periodStart);
  const frei = freiSet(days, keys);
  const plan = monthPlan(ym, s, frei, today);
  const sums = sumDays(keys, days, s);
  const before = sumDays(keys.filter((k) => k < today), days, s);

  let provEstimatedDays = 0, entries = 0;
  const hours = { total: 0, days: 0, prov: 0, tickets: 0 };
  const basics = { counted: 0, allDone: 0, perCheck: Object.fromEntries(s.basics.map((b) => [b.id, 0])) as Record<string, number> };
  for (const k of keys) {
    const d = liveDay(days[k]);
    if (!d) continue;
    entries++;
    if (d.prov === null && estimateProv(d, s) > 0) provEstimatedDays++;
    const h = dayHours(d);
    if (h > 0) { hours.total += h; hours.days++; hours.prov += dayProv(d, s); hours.tickets += tickets(d, s); }
    if (!d.frei) {
      basics.counted++;
      if (allChecks(d, s)) basics.allDone++;
      for (const b of s.basics) if (d.checks[b.id]) basics.perCheck[b.id]++;
    }
  }

  const f = plan.fraction;
  const rem = plan.remaining;
  const isCurrent = periodOf(today, s.periodStart) === ym;
  // Hochrechnung: aktueller Stand + Ø pro vergangenem Arbeitstag × noch kommende Arbeitstage (ab morgen)
  const canForecast = isCurrent && plan.elapsed >= FORECAST_MIN_DAYS;
  const futureDays = Math.max(0, rem - (isCurrent && hasSlot(plan, today, s, frei) ? 1 : 0));
  const forecast = (total: number, past: number) => (canForecast ? total + (past / plan.elapsed) * futureDays : null);

  const g = { ...s.goals, provMin: goal(s.goals, 'provMin'), provMax: goal(s.goals, 'provMax') };
  const goals: GoalRow[] = goalDefs(s).map(({ key, label }) => {
    const ist = sumOf(sums, key);
    const ziel = goal(g, key);
    const rest = Math.max(0, ziel - ist);
    return {
      key, label, ist, ziel,
      soll: ziel * f,
      behind: f > 0 && ist < ziel * f,
      rest,
      perDay: rem > 0 ? ceil1(rest / rem) : null,
      forecast: forecast(ist, sumOf(before, key)),
    };
  });

  const push = pushInfo(sums, s);
  const prov = sums.prov + (push?.bonus ?? 0);
  const provSoll = g.provMin * f;
  const perDay = (x: number) => (rem > 0 ? ` · ${Math.ceil(x / rem)} € pro Tag` : '');
  let provHint = '';
  if (g.provMin > 0 && prov < g.provMin) provHint = `noch ${Math.ceil(g.provMin - prov)} € bis Minimum${perDay(g.provMin - prov)}`;
  else if (g.provMax > 0 && prov < g.provMax) provHint = `${g.provMin > 0 ? 'Minimum erreicht · ' : ''}noch ${Math.ceil(g.provMax - prov)} € bis Ziel${perDay(g.provMax - prov)}`;
  else if (g.provMin > 0 || g.provMax > 0) provHint = 'Ziel erreicht ✓';

  const vvl = sums.cnt[VVL_ID] ?? 0, kv = sums.cnt[KV_ID] ?? 0;
  const vvlPlusQuote = hasCat(s, VVL_ID) ? pct(sums.vvlplus, vvl) : null;
  const vvlPlusTarget = hasCat(s, VVL_ID) && s.vvlPlus > 0 ? s.vvlPlus / 100 : null;
  const callsPerKv = kv > 0 ? sums.anrufe / kv : null;
  const kvMissing = Math.max(0, goal(g, KV_ID) - kv);
  return {
    ym, plan, sums, prov, provEstimatedDays, provSoll,
    provBehind: f > 0 && g.provMin > 0 && prov < provSoll,
    provHint,
    provForecast: (() => { const f = forecast(sums.prov, before.prov); return f === null ? null : f + (push?.bonus ?? 0); })(),
    isCurrent,
    goals,
    vvlPlusQuote,
    vvlPlusTarget,
    vvlPlusBehind: vvlPlusTarget !== null && vvlPlusQuote !== null && vvlPlusQuote < vvlPlusTarget - 1e-9,
    chain: {
      anrufe: sums.anrufe, termine: sums.termine, kv,
      showRate: pct(kv, sums.termine),
      callsPerKv,
      kvMissing,
      callsPerDayNeeded: callsPerKv !== null && rem > 0 && kvMissing > 0 ? Math.ceil((callsPerKv * kvMissing) / rem) : null,
    },
    basics,
    push,
    hours: (() => {
      const perDay = s.hours.week > 0 ? s.hours.week / workdaysPerWeek(s) : null;
      return {
        total: hours.total, days: hours.days,
        provPerHour: hours.total > 0 ? hours.prov / hours.total : null,
        ticketsPerHour: hours.total > 0 ? hours.tickets / hours.total : null,
        perDay,
        saldo: perDay !== null && hours.days > 0 ? hours.total - perDay * hours.days : null,
      };
    })(),
    entries,
  };
}

export interface DayTarget { key: string; label: string; target: number }

/**
 * Tagesziel: Was muss an `date` passieren, damit der Rest des Monats gleichmäßig auf
 * diesen Tag und die übrigen geplanten Arbeitstage verteilt ist? Basis: Stand vor diesem Tag.
 */
export function dayTargets(date: string, days: DayMap, s: Settings): DayTarget[] | null {
  if (!isWorkday(date, s.sat, s.state) || liveDay(days[date])?.frei) return null;
  const ym = periodOf(date, s.periodStart);
  const keys = periodKeys(ym, s.periodStart);
  const frei = freiSet(days, keys);
  const plan = monthPlan(ym, s, frei, date);
  const divisor = plan.remaining + (hasSlot(plan, date, s, frei) ? 0 : 1);
  const before = sumDays(keys.filter((k) => k < date), days, s);
  const g = s.goals;
  const out: DayTarget[] = goalDefs(s).map(({ key, label }) => ({
    key, label, target: Math.ceil(Math.max(0, goal(g, key) - sumOf(before, key)) / divisor),
  }));
  const min = goal(g, 'provMin'), max = goal(g, 'provMax');
  const threshold = min > 0 && before.prov < min ? min : max > 0 && before.prov < max ? max : 0;
  if (threshold > 0) out.push({ key: 'prov', label: 'Provision', target: Math.ceil((threshold - before.prov) / divisor) });
  return out.length ? out : null;
}

/** KV-Fenster: Termine der letzten 7 Tage (inkl. heute) und erwartete KV nach bisheriger Erscheinungsquote. */
export function kvPipeline(days: DayMap, today: string, s: Pick<Settings, 'cats'>) {
  const kvCat = findCat(s, KV_ID);
  let termine7 = 0;
  for (let i = 0; i < 7; i++) termine7 += liveDay(days[addDays(today, -i)])?.termine ?? 0;
  let kv = 0, termine = 0;
  for (const r of Object.values(days)) {
    const d = liveDay(r);
    if (d) { kv += kvCat ? catCount(d, kvCat) : 0; termine += d.termine; }
  }
  const rate = termine >= 5 ? Math.min(1, kv / termine) : null;
  return { termine7, rate, expected: rate !== null ? Math.round(termine7 * rate) : null };
}

export interface WeekdayAvg { dow: number; n: number; tickets: number; prov: number; vvlPlusQuote: number | null; provPerHour: number | null }
/** Durchschnitt pro Wochentag (nur erfasste, nicht freie Tage). `sFor` liefert die im Monat des Tages gültigen Einstellungen. */
export function weekdayAverages(days: DayMap, sFor: (k: string) => Settings, filter?: (k: string) => boolean): WeekdayAvg[] {
  const acc = Array.from({ length: 7 }, () => ({ n: 0, t: 0, p: 0, vvl: 0, plus: 0, h: 0, hp: 0 }));
  for (const [k, r] of Object.entries(days)) {
    const d = liveDay(r);
    if (!d || d.frei || (filter && !filter(k))) continue;
    const s = sFor(k);
    const a = acc[dow(k)];
    const hh = dayHours(d); if (hh > 0) { a.h += hh; a.hp += dayProv(d, s); }
    a.n++; a.t += tickets(d, s); a.p += dayProv(d, s); const vc = findCat(s, VVL_ID); a.vvl += vc ? catCount(d, vc) : 0; a.plus += d.vvlplus;
  }
  return [1, 2, 3, 4, 5, 6, 0].map((w) => {
    const a = acc[w];
    return { dow: w, n: a.n, tickets: a.n ? a.t / a.n : 0, prov: a.n ? a.p / a.n : 0, vvlPlusQuote: pct(a.plus, a.vvl), provPerHour: a.h > 0 ? a.hp / a.h : null };
  });
}

export interface BasicsGap { k: string; missing: string[]; unrecorded: boolean }

/**
 * Prämien-Check: vergangene Arbeitstage im Zeitraum, an denen nicht alle Basics abgehakt sind –
 * auch Tage ganz ohne Eintrag (ab dem ersten erfassten Tag). Freie Tage zählen nicht.
 */
export function basicsGaps(ym: string, days: DayMap, s: Settings, today: string): BasicsGap[] {
  if (!s.basics.length) return [];
  const first = Object.keys(days).filter((k) => liveDay(days[k])).sort()[0];
  if (!first) return [];
  const out: BasicsGap[] = [];
  for (const k of periodKeys(ym, s.periodStart)) {
    if (k >= today || k < first || !isWorkday(k, s.sat, s.state)) continue;
    const d = liveDay(days[k]);
    if (d?.frei) continue;
    if (!d) { out.push({ k, missing: s.basics.map((b) => b.label), unrecorded: true }); continue; }
    const missing = s.basics.filter((b) => !d.checks[b.id]).map((b) => b.label);
    if (missing.length) out.push({ k, missing, unrecorded: false });
  }
  return out;
}

/**
 * Engpass: das Kategorie-Ziel, das beim aktuellen Tempo am ehesten verfehlt wird.
 * Tempo = Hochrechnung ÷ Ziel (ab 3 Arbeitstagen), sonst Ist ÷ Soll. Unter 1 = Ziel in Gefahr.
 */
export function bottleneck(m: MonthStats): { row: GoalRow; pace: number } | null {
  let best: { row: GoalRow; pace: number } | null = null;
  for (const row of m.goals) {
    if (row.key === 'tickets' || row.rest <= 0) continue;
    const pace = row.forecast !== null ? row.forecast / row.ziel : row.soll >= 1 ? row.ist / row.soll : null;
    if (pace === null) continue;
    if (!best || pace < best.pace) best = { row, pace };
  }
  return best && best.pace < 1 ? best : null;
}
