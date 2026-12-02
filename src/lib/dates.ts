/** Datums-Hilfen auf Basis von Schlüsseln 'YYYY-MM-DD' (zeitzonen-/DST-sicher via UTC). */
export const pad = (n: number) => String(n).padStart(2, '0');
export const toKey = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

export function parseKey(k: string) {
  const [y, m, d] = k.split('-').map(Number);
  return { y, m, d };
}
const utc = (k: string) => { const { y, m, d } = parseKey(k); return new Date(Date.UTC(y, m - 1, d)); };
const fromUtc = (dt: Date) => toKey(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());

export const isValidKey = (k: unknown): k is string => {
  if (typeof k !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(k)) return false;
  const { y, m, d } = parseKey(k);
  return y >= 2000 && y <= 2100 && fromUtc(new Date(Date.UTC(y, m - 1, d))) === k;
};
export const isValidMonth = (ym: unknown): ym is string =>
  typeof ym === 'string' && /^\d{4}-\d{2}$/.test(ym) && isValidKey(ym + '-01');

/** 0 = Sonntag … 6 = Samstag */
export const dow = (k: string) => utc(k).getUTCDay();
export const addDays = (k: string, n: number) => { const dt = utc(k); dt.setUTCDate(dt.getUTCDate() + n); return fromUtc(dt); };
export const todayKey = (now = new Date()) => toKey(now.getFullYear(), now.getMonth() + 1, now.getDate());
export const monthOf = (k: string) => k.slice(0, 7);
export function addMonths(ym: string, n: number) {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}`;
}
export function daysInMonth(ym: string) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
export const monthKeys = (ym: string) => Array.from({ length: daysInMonth(ym) }, (_, i) => `${ym}-${pad(i + 1)}`);

export const WD_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const fmtDate = (k: string) => { const { y, m, d } = parseKey(k); return `${pad(d)}.${pad(m)}.${y}`; };
export const fmtDayLong = (k: string) => `${WD_SHORT[dow(k)]} ${fmtDate(k)}`;
export const fmtMonth = (ym: string) => { const [y, m] = ym.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };

/** Ostersonntag (Gauß/Meeus, gregorianisch) */
export function easter(y: number): string {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return toKey(y, month, day);
}

const holidayCache = new Map<number, Map<string, string>>();
/** Gesetzliche Feiertage Niedersachsen */
export function holidaysNI(y: number): Map<string, string> {
  const hit = holidayCache.get(y);
  if (hit) return hit;
  const e = easter(y);
  const map = new Map<string, string>([
    [toKey(y, 1, 1), 'Neujahr'],
    [addDays(e, -2), 'Karfreitag'],
    [addDays(e, 1), 'Ostermontag'],
    [toKey(y, 5, 1), 'Tag der Arbeit'],
    [addDays(e, 39), 'Christi Himmelfahrt'],
    [addDays(e, 50), 'Pfingstmontag'],
    [toKey(y, 10, 3), 'Tag der Deutschen Einheit'],
    [toKey(y, 10, 31), 'Reformationstag'],
    [toKey(y, 12, 25), '1. Weihnachtstag'],
    [toKey(y, 12, 26), '2. Weihnachtstag'],
  ]);
  holidayCache.set(y, map);
  return map;
}
export const holidayName = (k: string) => holidaysNI(parseKey(k).y).get(k);

/** Mo–Sa (bzw. Mo–Fr) – ohne Feiertagsprüfung */
export const isShopWeekday = (k: string, sat: boolean) => { const w = dow(k); return w >= 1 && w <= (sat ? 6 : 5); };
export const isWorkday = (k: string, sat: boolean) => isShopWeekday(k, sat) && !holidayName(k);

export interface PlanOpts { sat: boolean; free: number }
export interface WeekSeg { keys: string[]; shopDays: number; workdays: number; quota: number; marked: number; planned: number; elapsed: number }
export interface MonthPlan {
  /** Mo–Sa ohne Feiertage */
  rawWorkdays: number;
  /** abgezogene freie Tage (Kontingent bzw. mehr, wenn mehr markiert) */
  offDays: number;
  /** geplante Arbeitstage */
  planned: number;
  /** vergangene Arbeitstage (vor heute) */
  elapsed: number;
  /** verbleibende Arbeitstage inkl. heute */
  remaining: number;
  /** Soll-Anteil 0..1 */
  fraction: number;
  weeks: WeekSeg[];
}

/**
 * Arbeitstage eines Monats.
 * Pro Kalenderwoche (Mo–So, beschnitten auf den Monat) wird ein Freie-Tage-Kontingent abgezogen:
 * round(free × Shop-Wochentage der Teilwoche ÷ 6 (bzw. 5)), höchstens so viele wie Arbeitstage.
 * Als „frei“ markierte Arbeitstage verbrauchen dieses Kontingent; mehr markierte Tage ziehen zusätzlich ab.
 * Vergangen = Arbeitstage vor `today`, die nicht frei markiert sind, gedeckelt auf die geplanten Tage der Woche.
 */
export function monthPlan(ym: string, opts: PlanOpts, freiKeys: Set<string>, today: string): MonthPlan {
  const weeks: WeekSeg[] = [];
  let cur: string[] = [];
  for (const k of monthKeys(ym)) {
    cur.push(k);
    if (dow(k) === 0) { weeks.push(seg(cur)); cur = []; }
  }
  if (cur.length) weeks.push(seg(cur));

  function seg(keys: string[]): WeekSeg {
    const fullWeek = opts.sat ? 6 : 5;
    const shopDays = keys.filter((k) => isShopWeekday(k, opts.sat)).length;
    const work = keys.filter((k) => isWorkday(k, opts.sat));
    const quota = Math.min(work.length, Math.round((Math.max(0, opts.free) * shopDays) / fullWeek));
    const marked = work.filter((k) => freiKeys.has(k)).length;
    const planned = work.length - Math.min(work.length, Math.max(quota, marked));
    const pastWorked = work.filter((k) => k < today && !freiKeys.has(k)).length;
    return { keys, shopDays, workdays: work.length, quota, marked, planned, elapsed: Math.min(planned, pastWorked) };
  }

  const rawWorkdays = weeks.reduce((s, w) => s + w.workdays, 0);
  const planned = weeks.reduce((s, w) => s + w.planned, 0);
  const elapsed = weeks.reduce((s, w) => s + w.elapsed, 0);
  return {
    rawWorkdays,
    offDays: rawWorkdays - planned,
    planned,
    elapsed,
    remaining: planned - elapsed,
    fraction: planned > 0 ? elapsed / planned : 0,
    weeks,
  };
}
