import type { StateCode } from './dates';

/** Tarif innerhalb einer Kategorie; zählt mit Satz und Ticket-Regel der Kategorie. */
export interface Tariff { id: string; label: string }
/** Verkaufs-Kategorie (z. B. NEU, VVL). Die id bleibt fest, der Name ist frei änderbar. */
export interface Category { id: string; label: string; ticket: boolean; tariffs?: Tariff[] }
/** Tägliche Pflicht-Checkliste („Basics“) */
export interface Basic { id: string; label: string }

/** Kategorien mit Sonderrolle: VVL → Quote „VVL mit Option“, KV → Rückruf-Kette */
export const VVL_ID = 'vvl';
export const KV_ID = 'kv';

export const DEFAULT_CATS: Category[] = [
  { id: 'neu', label: 'NEU', ticket: true },
  { id: 'vvl', label: 'VVL', ticket: true },
  { id: 'dsl', label: 'DSL', ticket: true },
  { id: 'kv', label: 'KV', ticket: true },
  { id: 'handy', label: 'Handy', ticket: true },
  { id: 'sonst', label: 'Sonstige', ticket: true },
];
export const DEFAULT_BASICS: Basic[] = [
  { id: 'doku', label: 'Doku' },
  { id: 'zeit', label: 'Pünktlich' },
  { id: 'kleid', label: 'Kleidung/Schild' },
  { id: 'rein', label: 'Reinigung' },
  { id: 'handyfrei', label: 'Kein Privathandy' },
];
export const MAX_CATS = 12;
export const MAX_BASICS = 10;
export const MAX_TARIFFS = 15;
export const LABEL_MAX = 20;
/** Feldnamen, die keine Kategorie/Basic-id sein dürfen (Ziele, Sync-Spalten) */
export const RESERVED_IDS = new Set([
  'tickets', 'provmin', 'provmax', 'provMin', 'provMax', 'datum', 'ts', 'frei', 'anrufe', 'termine', 'vvlplus',
  'prov', 'prov_report', 'provision', 'energie', 'notiz', 'geloescht', 'cnt', 'checks', 'note', 'energy', 'push', 'start', 'ende', 'end', 'pause', 'stunden', 'hours',
]);
export const isValidId = (x: unknown): x is string => typeof x === 'string' && /^[a-z][a-z0-9_]{0,31}$/.test(x) && !RESERVED_IDS.has(x);

/** Neue, eindeutige id aus einem Namen, z. B. „Zubehör“ → c_zubehoer */
export function makeId(prefix: 'c' | 'b' | 't', label: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const slug = label.toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 16) || 'x';
  const base = `${prefix}_${slug}`;
  let id = base;
  for (let i = 2; used.has(id); i++) id = `${base}_${i}`;
  return id;
}

export const ACTIVITY_KEYS = ['anrufe', 'termine', 'vvlplus'] as const;
export type ActivityKey = (typeof ACTIVITY_KEYS)[number];
export const ACTIVITY_LABELS: Record<ActivityKey, string> = {
  anrufe: 'Anrufe', termine: 'Termine vereinbart', vvlplus: 'VVL mit Option',
};

export interface Day {
  ts: number;
  /** Anzahl Abschlüsse pro Kategorie-id */
  cnt: Record<string, number>;
  anrufe: number; termine: number; vvlplus: number;
  /** Provision laut Live-Report; null = Schätzung */
  prov: number | null;
  /** erledigte Basics pro Basic-id */
  checks: Record<string, boolean>;
  energy: number;
  note: string;
  frei: boolean;
  /** Arbeitszeit 'HH:MM' ('' = nicht erfasst) und Pause in Minuten */
  start: string;
  end: string;
  pause: number;
}
export interface Deleted { del: true; ts: number }
export type DayRecord = Day | Deleted;
export type DayMap = Record<string, DayRecord>;

export const isDeleted = (r: DayRecord | undefined): r is Deleted => !!r && (r as Deleted).del === true;
export const liveDay = (r: DayRecord | undefined): Day | undefined => (r && !isDeleted(r) ? r : undefined);
export const count = (d: Day, id: string) => d.cnt[id] ?? 0;
/** Abschlüsse einer Kategorie: ohne Tarif erfasste + Summe ihrer Tarife */
export const catCount = (d: Day, c: Category) => (d.cnt[c.id] ?? 0) + (c.tariffs ?? []).reduce((n, t) => n + (d.cnt[t.id] ?? 0), 0);
export const findCat = (s: Pick<Settings, 'cats'>, id: string) => s.cats.find((c) => c.id === id);
/** Schlüssel des PUSH-Satzes einer Kategorie in `rates` */
export const pushKey = (id: string) => `push.${id}`;
/** Wie PUSH bezahlt wird: nur Abschlüsse über dem Ziel oder alle Abschlüsse der Kategorie */
export type PushMode = 'above' | 'all';

/** Monatsziele: tickets, provMin, provMax und je Kategorie-id. Fehlend = 0 = kein Ziel. */
export type Goals = Record<string, number>;
/** Provision pro Abschluss je Kategorie-id, PUSH-Sätze unter `push.<id>` */
export type Rates = Record<string, number>;
export const goal = (g: Goals, k: string) => g[k] ?? 0;

export interface Settings {
  cats: Category[];
  basics: Basic[];
  /** Bundesland für die Feiertage */
  state: StateCode;
  /** Erster Tag des Abrechnungszeitraums (1 = Kalendermonat) */
  periodStart: number;
  /** Vorgabe für neue Monate */
  goals: Goals;
  rates: Rates;
  sat: boolean;
  free: number;
  /** Ziel-Quote „VVL mit Option“ in Prozent, 0 = kein Ziel */
  vvlPlus: number;
  /** Prämie in € für erfüllte Basics, 0 = keine */
  bonus: number;
  /** PUSH: freigeschaltet, wenn alle Kategorie-Ziele erreicht sind */
  pushMode: PushMode;
  /** Persönlich (nicht Teil der Team-Vorlage): Vertragsstunden pro Woche (0 = aus) und Standardschicht */
  hours: HoursCfg;
}
export interface HoursCfg { week: number; start: string; end: string; pause: number }
export const emptyHours = (): HoursCfg => ({ week: 0, start: '', end: '', pause: 0 });
export const isTime = (x: unknown): x is string => typeof x === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x);
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** Netto-Arbeitsstunden aus Von/Bis/Pause (0, wenn unvollständig) */
export function shiftHours(start: string | undefined, end: string | undefined, pause = 0): number {
  if (!isTime(start) || !isTime(end)) return 0;
  const m = mins(end) - mins(start) - (pause || 0);
  return m > 0 ? m / 60 : 0;
}
export const dayHours = (d: Day) => (d.frei ? 0 : shiftHours(d.start, d.end, d.pause));
/** Ziele und Provisionssätze, die für einen bestimmten Monat gelten (Zielvereinbarung des Monats). */
export interface MonthCfg { goals: Goals; rates: Rates }
export type MonthCfgs = Record<string, MonthCfg>;

export const NOTE_MAX = 1000;

export const emptyGoals = (): Goals => ({ tickets: 0, provMin: 0, provMax: 0 });
export const emptyRates = (): Rates => ({});

/** Neutrale Vorgaben – jede:r trägt die eigene Zielvereinbarung ein oder übernimmt eine Team-Vorlage. */
export const defaultSettings = (): Settings => ({
  cats: DEFAULT_CATS.map((c) => ({ ...c })),
  basics: DEFAULT_BASICS.map((b) => ({ ...b })),
  state: 'NI',
  periodStart: 1,
  goals: emptyGoals(),
  rates: emptyRates(),
  sat: true,
  free: 1,
  vvlPlus: 0,
  bonus: 0,
  pushMode: 'above',
  hours: emptyHours(),
});

export const hasCat = (s: Pick<Settings, 'cats'>, id: string) => s.cats.some((c) => c.id === id);

/** Einstellungen mit den Zielen/Sätzen, die im Monat `ym` gelten. */
export function forMonth(s: Settings, cfgs: MonthCfgs, ym: string): Settings {
  const c = cfgs[ym];
  return c ? { ...s, goals: c.goals, rates: c.rates } : s;
}

export const emptyDay = (): Day => ({
  ts: 0,
  cnt: {},
  anrufe: 0, termine: 0, vvlplus: 0,
  prov: null,
  checks: {},
  energy: 0,
  note: '',
  frei: false,
  start: '',
  end: '',
  pause: 0,
});
