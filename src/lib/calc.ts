import { CHECK_KEYS, type Day, type DayMap, type Rates, type Settings, TICKET_KEYS, liveDay } from './model';
import { type MonthPlan, addDays, dow, isWorkday, monthKeys, monthOf, monthPlan } from './dates';

export const tickets = (d: Day, s: Pick<Settings, 'kvTicket'>) =>
  d.neu + d.vvl + d.dsl + d.handy + d.sonst + (s.kvTicket ? d.kv : 0);

/** Schätzung: Anzahl × Provisionssatz */
export const estimateProv = (d: Day, r: Rates) => TICKET_KEYS.reduce((s, k) => s + d[k] * (r[k] ?? 0), 0);

/** Report-Wert, sonst Schätzung */
export const dayProv = (d: Day, r: Rates) => (d.prov !== null && d.prov !== undefined ? d.prov : estimateProv(d, r));

export const allChecks = (d: Day) => CHECK_KEYS.every((k) => d.checks[k]);
export const checkCount = (d: Day) => CHECK_KEYS.filter((k) => d.checks[k]).length;

export const pct = (a: number, b: number) => (b > 0 ? a / b : null);
const ceil1 = (n: number) => Math.ceil(n * 10 - 1e-9) / 10;

const SUM_FIELDS = ['neu', 'vvl', 'dsl', 'kv', 'handy', 'sonst', 'anrufe', 'termine', 'vvlplus'] as const;
export type Sums = Record<(typeof SUM_FIELDS)[number] | 'tickets' | 'prov', number>;

export function sumDays(keys: string[], days: DayMap, s: Settings): Sums {
  const out: Sums = { neu: 0, vvl: 0, dsl: 0, kv: 0, handy: 0, sonst: 0, anrufe: 0, termine: 0, vvlplus: 0, tickets: 0, prov: 0 };
  for (const k of keys) {
    const d = liveDay(days[k]);
    if (!d) continue;
    for (const f of SUM_FIELDS) out[f] += d[f];
    out.tickets += tickets(d, s);
    out.prov += dayProv(d, s.rates);
  }
  return out;
}

export type GoalKey = 'tickets' | 'neu' | 'vvl' | 'dsl' | 'kv';
export const GOAL_DEFS: { key: GoalKey; label: string }[] = [
  { key: 'tickets', label: 'Tickets' },
  { key: 'neu', label: 'NEU' },
  { key: 'vvl', label: 'VVL' },
  { key: 'dsl', label: 'DSL' },
  { key: 'kv', label: 'KV' },
];

export interface GoalRow {
  key: GoalKey;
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
  basics: { counted: number; allFive: number; doku: number; perCheck: Record<string, number> };
  entries: number;
}

export function freiSet(days: DayMap, ym?: string) {
  const s = new Set<string>();
  for (const [k, r] of Object.entries(days)) {
    const d = liveDay(r);
    if (d?.frei && (!ym || monthOf(k) === ym)) s.add(k);
  }
  return s;
}

/** Ist `date` ein Arbeitstag, für den in seiner Woche noch geplante Kapazität frei ist? */
function hasSlot(plan: MonthPlan, date: string, sat: boolean, frei: Set<string>) {
  if (!isWorkday(date, sat) || frei.has(date)) return false;
  const w = plan.weeks.find((x) => x.keys.includes(date));
  return !!w && w.planned - w.elapsed > 0;
}

/** Mindestanzahl vergangener Arbeitstage für eine Hochrechnung */
export const FORECAST_MIN_DAYS = 3;

export function monthStats(ym: string, days: DayMap, s: Settings, today: string): MonthStats {
  const frei = freiSet(days, ym);
  const plan = monthPlan(ym, { sat: s.sat, free: s.free }, frei, today);
  const keys = monthKeys(ym);
  const sums = sumDays(keys, days, s);
  const before = sumDays(keys.filter((k) => k < today), days, s);

  let provEstimatedDays = 0, entries = 0;
  const basics = { counted: 0, allFive: 0, doku: 0, perCheck: Object.fromEntries(CHECK_KEYS.map((k) => [k, 0])) as Record<string, number> };
  for (const k of keys) {
    const d = liveDay(days[k]);
    if (!d) continue;
    entries++;
    if (d.prov === null && estimateProv(d, s.rates) > 0) provEstimatedDays++;
    if (!d.frei) {
      basics.counted++;
      if (allChecks(d)) basics.allFive++;
      if (d.checks.doku) basics.doku++;
      for (const c of CHECK_KEYS) if (d.checks[c]) basics.perCheck[c]++;
    }
  }

  const f = plan.fraction;
  const rem = plan.remaining;
  const isCurrent = monthOf(today) === ym;
  // Hochrechnung: aktueller Stand + Ø pro vergangenem Arbeitstag × noch kommende Arbeitstage (ab morgen)
  const canForecast = isCurrent && plan.elapsed >= FORECAST_MIN_DAYS;
  const futureDays = Math.max(0, rem - (isCurrent && hasSlot(plan, today, s.sat, frei) ? 1 : 0));
  const forecast = (total: number, past: number) => (canForecast ? total + (past / plan.elapsed) * futureDays : null);

  const g = s.goals;
  const goals: GoalRow[] = GOAL_DEFS.filter((d) => g[d.key] > 0).map(({ key, label }) => {
    const ist = sums[key];
    const ziel = g[key];
    const rest = Math.max(0, ziel - ist);
    return {
      key, label, ist, ziel,
      soll: ziel * f,
      behind: f > 0 && ist < ziel * f,
      rest,
      perDay: rem > 0 ? ceil1(rest / rem) : null,
      forecast: forecast(ist, before[key]),
    };
  });

  const prov = sums.prov;
  const provSoll = g.provMin * f;
  const perDay = (x: number) => (rem > 0 ? ` · ${Math.ceil(x / rem)} € pro Tag` : '');
  let provHint = '';
  if (g.provMin > 0 && prov < g.provMin) provHint = `noch ${Math.ceil(g.provMin - prov)} € bis Minimum${perDay(g.provMin - prov)}`;
  else if (g.provMax > 0 && prov < g.provMax) provHint = `${g.provMin > 0 ? 'Minimum erreicht · ' : ''}noch ${Math.ceil(g.provMax - prov)} € bis Ziel${perDay(g.provMax - prov)}`;
  else if (g.provMin > 0 || g.provMax > 0) provHint = 'Ziel erreicht ✓';

  const vvlPlusQuote = pct(sums.vvlplus, sums.vvl);
  const vvlPlusTarget = s.vvlPlus > 0 ? s.vvlPlus / 100 : null;
  const callsPerKv = sums.kv > 0 ? sums.anrufe / sums.kv : null;
  const kvMissing = Math.max(0, g.kv - sums.kv);
  return {
    ym, plan, sums, prov, provEstimatedDays, provSoll,
    provBehind: f > 0 && g.provMin > 0 && prov < provSoll,
    provHint,
    provForecast: forecast(prov, before.prov),
    isCurrent,
    goals,
    vvlPlusQuote,
    vvlPlusTarget,
    vvlPlusBehind: vvlPlusTarget !== null && vvlPlusQuote !== null && vvlPlusQuote < vvlPlusTarget - 1e-9,
    chain: {
      anrufe: sums.anrufe, termine: sums.termine, kv: sums.kv,
      showRate: pct(sums.kv, sums.termine),
      callsPerKv,
      kvMissing,
      callsPerDayNeeded: callsPerKv !== null && rem > 0 && kvMissing > 0 ? Math.ceil((callsPerKv * kvMissing) / rem) : null,
    },
    basics,
    entries,
  };
}

export interface DayTarget { key: GoalKey | 'prov'; label: string; target: number }

/**
 * Tagesziel: Was muss an `date` passieren, damit der Rest des Monats gleichmäßig auf
 * diesen Tag und die übrigen geplanten Arbeitstage verteilt ist? Basis: Stand vor diesem Tag.
 */
export function dayTargets(date: string, days: DayMap, s: Settings): DayTarget[] | null {
  if (!isWorkday(date, s.sat) || liveDay(days[date])?.frei) return null;
  const ym = monthOf(date);
  const frei = freiSet(days, ym);
  const plan = monthPlan(ym, { sat: s.sat, free: s.free }, frei, date);
  const divisor = plan.remaining + (hasSlot(plan, date, s.sat, frei) ? 0 : 1);
  const before = sumDays(monthKeys(ym).filter((k) => k < date), days, s);
  const g = s.goals;
  const out: DayTarget[] = GOAL_DEFS.filter((d) => g[d.key] > 0).map(({ key, label }) => ({
    key, label, target: Math.ceil(Math.max(0, g[key] - before[key]) / divisor),
  }));
  const threshold = g.provMin > 0 && before.prov < g.provMin ? g.provMin : g.provMax > 0 && before.prov < g.provMax ? g.provMax : 0;
  if (threshold > 0) out.push({ key: 'prov', label: 'Provision', target: Math.ceil((threshold - before.prov) / divisor) });
  return out.length ? out : null;
}

/** KV-Fenster: Termine der letzten 7 Tage (inkl. heute) und erwartete KV nach bisheriger Erscheinungsquote. */
export function kvPipeline(days: DayMap, today: string) {
  let termine7 = 0;
  for (let i = 0; i < 7; i++) termine7 += liveDay(days[addDays(today, -i)])?.termine ?? 0;
  let kv = 0, termine = 0;
  for (const r of Object.values(days)) {
    const d = liveDay(r);
    if (d) { kv += d.kv; termine += d.termine; }
  }
  const rate = termine >= 5 ? Math.min(1, kv / termine) : null;
  return { termine7, rate, expected: rate !== null ? Math.round(termine7 * rate) : null };
}

export interface WeekdayAvg { dow: number; n: number; tickets: number; prov: number; vvlPlusQuote: number | null }
/** Durchschnitt pro Wochentag (nur erfasste, nicht freie Tage). `sFor` liefert die im Monat des Tages gültigen Einstellungen. */
export function weekdayAverages(days: DayMap, sFor: (k: string) => Settings, filter?: (k: string) => boolean): WeekdayAvg[] {
  const acc = Array.from({ length: 7 }, () => ({ n: 0, t: 0, p: 0, vvl: 0, plus: 0 }));
  for (const [k, r] of Object.entries(days)) {
    const d = liveDay(r);
    if (!d || d.frei || (filter && !filter(k))) continue;
    const s = sFor(k);
    const a = acc[dow(k)];
    a.n++; a.t += tickets(d, s); a.p += dayProv(d, s.rates); a.vvl += d.vvl; a.plus += d.vvlplus;
  }
  return [1, 2, 3, 4, 5, 6, 0].map((w) => {
    const a = acc[w];
    return { dow: w, n: a.n, tickets: a.n ? a.t / a.n : 0, prov: a.n ? a.p / a.n : 0, vvlPlusQuote: pct(a.plus, a.vvl) };
  });
}
