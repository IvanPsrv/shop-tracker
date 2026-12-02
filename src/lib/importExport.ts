import { CHECK_KEYS, COUNT_KEYS, type DayMap, type DayRecord, type Goals, type MonthCfgs, NOTE_MAX, type Rates, type Settings, TICKET_KEYS, defaultSettings, emptyDay, emptyGoals, emptyRates } from './model';
import { isValidKey, isValidMonth, monthOf } from './dates';

export interface ExportMonth { days: Record<string, DayRecord>; goals?: Goals; rates?: Rates }
export interface ExportFile {
  app: 'shop-tracker';
  version: 1;
  exported: string;
  settings: Settings;
  months: Record<string, ExportMonth>;
}

export function buildExport(settings: Settings, days: DayMap, cfgs: MonthCfgs = {}, now = new Date()): ExportFile {
  const months: Record<string, ExportMonth> = {};
  for (const k of Object.keys(days).sort()) (months[monthOf(k)] ??= { days: {} }).days[k] = days[k];
  for (const [ym, c] of Object.entries(cfgs)) {
    const m = (months[ym] ??= { days: {} });
    m.goals = c.goals;
    m.rates = c.rates;
  }
  const sorted = Object.fromEntries(Object.keys(months).sort().map((ym) => [ym, months[ym]]));
  return { app: 'shop-tracker', version: 1, exported: now.toISOString(), settings, months: sorted };
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
/** Zahl ≥ 0, sonst Fallback */
const num = (x: unknown, fallback = 0, int = false): number => {
  const n = typeof x === 'string' && x.trim() !== '' ? Number(x) : x;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return fallback;
  return int ? Math.round(n) : n;
};

export function sanitizeDay(raw: unknown): DayRecord | null {
  if (!isObj(raw)) return null;
  const ts = num(raw.ts, 0);
  if (raw.del === true) return { del: true, ts };
  const d = emptyDay();
  d.ts = ts;
  for (const k of COUNT_KEYS) d[k] = num(raw[k], 0, true);
  d.prov = raw.prov === null || raw.prov === undefined || raw.prov === '' ? null : num(raw.prov, NaN);
  if (Number.isNaN(d.prov)) d.prov = null;
  if (isObj(raw.checks)) for (const c of CHECK_KEYS) d.checks[c] = raw.checks[c] === true;
  d.energy = Math.min(5, num(raw.energy, 0, true));
  d.note = typeof raw.note === 'string' ? raw.note.slice(0, NOTE_MAX) : '';
  d.frei = raw.frei === true;
  return d;
}

export function sanitizeGoals(raw: unknown, base: Goals = emptyGoals()): Goals {
  const g = { ...base };
  if (isObj(raw)) for (const k of Object.keys(g) as (keyof Goals)[]) g[k] = num(raw[k], g[k]);
  return g;
}
export function sanitizeRates(raw: unknown, base: Rates = emptyRates()): Rates {
  const r = { ...base };
  if (isObj(raw)) for (const k of TICKET_KEYS) r[k] = num(raw[k], r[k]);
  return r;
}

export function sanitizeSettings(raw: unknown): Settings {
  const s = defaultSettings();
  if (!isObj(raw)) return s;
  s.goals = sanitizeGoals(raw.goals, s.goals);
  s.rates = sanitizeRates(raw.rates, s.rates);
  if (typeof raw.kvTicket === 'boolean') s.kvTicket = raw.kvTicket;
  if (typeof raw.sat === 'boolean') s.sat = raw.sat;
  s.free = Math.min(6, num(raw.free, s.free, true));
  s.vvlPlus = Math.min(100, num(raw.vvlPlus, 0));
  s.bonus = num(raw.bonus, 0);
  return s;
}

export function sanitizeCfgs(raw: unknown): MonthCfgs {
  const out: MonthCfgs = {};
  if (!isObj(raw)) return out;
  for (const [ym, c] of Object.entries(raw)) {
    if (isValidMonth(ym) && isObj(c)) out[ym] = { goals: sanitizeGoals(c.goals), rates: sanitizeRates(c.rates) };
  }
  return out;
}

export interface ParsedImport { settings: Settings | null; days: DayMap; cfgs: MonthCfgs; skipped: string[] }

/** Prüft und bereinigt eine Import-Datei. Wirft bei ungültigem Format. */
export function parseImport(input: string | unknown): ParsedImport {
  let data: unknown = input;
  if (typeof input === 'string') {
    try { data = JSON.parse(input.trim()); } catch { throw new Error('Kein gültiges JSON.'); }
  }
  if (!isObj(data)) throw new Error('Unerwartetes Format.');
  if (data.app !== 'shop-tracker') throw new Error('Das ist keine Shop-Tracker-Datei („app“ fehlt oder falsch).');
  if (!isObj(data.months)) throw new Error('„months“ fehlt.');
  const days: DayMap = {};
  const cfgs: MonthCfgs = {};
  const skipped: string[] = [];
  for (const [ym, m] of Object.entries(data.months)) {
    if (!isValidMonth(ym) || !isObj(m)) { skipped.push(ym); continue; }
    if (isObj(m.goals) || isObj(m.rates)) cfgs[ym] = { goals: sanitizeGoals(m.goals), rates: sanitizeRates(m.rates) };
    if (!isObj(m.days)) continue;
    for (const [k, raw] of Object.entries(m.days)) {
      if (!isValidKey(k) || monthOf(k) !== ym) { skipped.push(k); continue; }
      const rec = sanitizeDay(raw);
      if (!rec) { skipped.push(k); continue; }
      const prev = days[k];
      if (!prev || rec.ts > prev.ts) days[k] = rec;
    }
  }
  return { settings: isObj(data.settings) ? sanitizeSettings(data.settings) : null, days, cfgs, skipped };
}

export interface MergeResult { merged: DayMap; changed: string[] }
/** Pro Tag gewinnt der neuere Zeitstempel `ts`. Bei Gleichstand bleibt der lokale Stand. */
export function mergeDays(local: DayMap, incoming: DayMap): MergeResult {
  const merged: DayMap = { ...local };
  const changed: string[] = [];
  for (const [k, rec] of Object.entries(incoming)) {
    const cur = local[k];
    if (!cur || rec.ts > cur.ts) {
      // Ein Löschmarker ohne lokalen Tag wird trotzdem gespeichert (verhindert spätere Wiederkehr).
      merged[k] = rec;
      changed.push(k);
    }
  }
  return { merged, changed: changed.sort() };
}

/** Monatsziele: fehlende werden ergänzt; mit `overwrite` gewinnen die importierten. */
export function mergeCfgs(local: MonthCfgs, incoming: MonthCfgs, overwrite: boolean): MonthCfgs {
  const out = { ...local };
  for (const [ym, c] of Object.entries(incoming)) if (overwrite || !out[ym]) out[ym] = c;
  return out;
}
