import { ACTIVITY_KEYS, type Basic, type Category, DEFAULT_BASICS, DEFAULT_CATS, type DayMap, type DayRecord, type Goals, LABEL_MAX, MAX_BASICS, MAX_CATS, MAX_TARIFFS, type Tariff,
  type MonthCfgs, NOTE_MAX, isTime, type Rates, type Settings, defaultSettings, emptyDay, emptyGoals, emptyRates, isValidId } from './model';
import { isStateCode, isValidKey, isValidMonth, monthOf } from './dates';

/** Felder des alten Formats (v1), die in `cnt` übernommen werden */
const LEGACY_CNT = ['neu', 'vvl', 'dsl', 'kv', 'handy', 'sonst'];
const MAX_KEYS = 60;

export interface ExportMonth { days: Record<string, DayRecord>; goals?: Goals; rates?: Rates }
export interface ExportFile {
  app: 'shop-tracker';
  version: 2;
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
  return { app: 'shop-tracker', version: 2, exported: now.toISOString(), settings, months: sorted };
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
  if (isObj(raw.cnt)) {
    for (const [k, v] of Object.entries(raw.cnt).slice(0, MAX_KEYS)) { const n = num(v, 0, true); if (isValidId(k) && n > 0) d.cnt[k] = n; }
  } else {
    for (const k of LEGACY_CNT) { const n = num(raw[k], 0, true); if (n > 0) d.cnt[k] = n; }
  }
  for (const k of ACTIVITY_KEYS) d[k] = num(raw[k], 0, true);
  d.prov = raw.prov === null || raw.prov === undefined || raw.prov === '' ? null : num(raw.prov, NaN);
  if (Number.isNaN(d.prov)) d.prov = null;
  if (isObj(raw.checks)) for (const [k, v] of Object.entries(raw.checks).slice(0, MAX_KEYS)) if (isValidId(k) && v === true) d.checks[k] = true;
  d.energy = Math.min(5, num(raw.energy, 0, true));
  d.note = typeof raw.note === 'string' ? raw.note.slice(0, NOTE_MAX) : '';
  d.frei = raw.frei === true;
  if (isTime(raw.start)) d.start = raw.start;
  if (isTime(raw.end)) d.end = raw.end;
  d.pause = Math.min(600, num(raw.pause, 0, true));
  return d;
}

const isGoalKey = (k: string) => k === 'tickets' || k === 'provMin' || k === 'provMax' || isValidId(k);

export function sanitizeGoals(raw: unknown, base: Goals = emptyGoals()): Goals {
  const g = { ...base };
  if (isObj(raw)) for (const [k, v] of Object.entries(raw).slice(0, MAX_KEYS)) if (isGoalKey(k)) g[k] = num(v, g[k] ?? 0);
  return g;
}
const isRateKey = (k: string) => (k.startsWith('push.') ? isValidId(k.slice(5)) : isValidId(k));
export function sanitizeRates(raw: unknown, base: Rates = emptyRates()): Rates {
  const r = { ...base };
  if (isObj(raw)) for (const [k, v] of Object.entries(raw).slice(0, MAX_KEYS)) if (isRateKey(k)) r[k] = num(v, r[k] ?? 0);
  return r;
}

const cleanLabel = (x: unknown, fallback: string) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, LABEL_MAX) : fallback);

/** Kategorien prüfen. Fehlen sie (altes Format), gelten die bisherigen festen Kategorien; `kvTicket` (v1) wird übernommen. */
export function sanitizeCats(raw: unknown, legacyKvTicket?: unknown): Category[] {
  const out: Category[] = [];
  const used = new Set<string>();
  if (Array.isArray(raw)) {
    for (const c of raw) {
      if (out.length >= MAX_CATS) break;
      if (!isObj(c) || !isValidId(c.id) || used.has(c.id)) continue;
      used.add(c.id);
      const cat: Category = { id: c.id, label: cleanLabel(c.label, c.id), ticket: c.ticket !== false };
      out.push(cat);
      if (!Array.isArray(c.tariffs)) continue;
      const tariffs: Tariff[] = [];
      for (const t of c.tariffs) {
        if (tariffs.length >= MAX_TARIFFS) break;
        if (!isObj(t) || !isValidId(t.id) || used.has(t.id)) continue;
        used.add(t.id);
        tariffs.push({ id: t.id, label: cleanLabel(t.label, t.id) });
      }
      if (tariffs.length) cat.tariffs = tariffs;
    }
  }
  if (out.length) return out;
  return DEFAULT_CATS.map((c) => ({ ...c, ticket: c.id === 'kv' ? legacyKvTicket !== false : c.ticket }));
}
export function sanitizeBasics(raw: unknown, catIds: string[] = []): Basic[] {
  if (!Array.isArray(raw)) return DEFAULT_BASICS.map((b) => ({ ...b }));
  const out: Basic[] = [];
  for (const b of raw) {
    if (out.length >= MAX_BASICS) break;
    if (!isObj(b) || !isValidId(b.id) || catIds.includes(b.id) || out.some((x) => x.id === b.id)) continue;
    out.push({ id: b.id, label: cleanLabel(b.label, b.id) });
  }
  return out;
}

export function sanitizeSettings(raw: unknown): Settings {
  const s = defaultSettings();
  if (!isObj(raw)) return s;
  s.cats = sanitizeCats(raw.cats, raw.kvTicket);
  s.basics = sanitizeBasics(raw.basics, s.cats.flatMap((c) => [c.id, ...(c.tariffs ?? []).map((t) => t.id)]));
  if (isStateCode(raw.state)) s.state = raw.state;
  s.periodStart = Math.min(28, Math.max(1, num(raw.periodStart, 1, true)));
  s.goals = sanitizeGoals(raw.goals, s.goals);
  s.rates = sanitizeRates(raw.rates, s.rates);
  if (typeof raw.sat === 'boolean') s.sat = raw.sat;
  s.free = Math.min(6, num(raw.free, s.free, true));
  s.vvlPlus = Math.min(100, num(raw.vvlPlus, 0));
  s.bonus = num(raw.bonus, 0);
  if (raw.pushMode === 'all') s.pushMode = 'all';
  if (isObj(raw.hours)) {
    const h = raw.hours;
    s.hours = { week: Math.min(80, num(h.week, 0)), start: isTime(h.start) ? h.start : '', end: isTime(h.end) ? h.end : '', pause: Math.min(600, num(h.pause, 0, true)) };
  }
  return s;
}

/** Braucht der gespeicherte Stand eine Umwandlung ins aktuelle Format? */
export const isLegacySettings = (raw: unknown) => isObj(raw) && !Array.isArray(raw.cats);
export const isLegacyDay = (raw: unknown) => isObj(raw) && raw.del !== true && !isObj(raw.cnt);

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
