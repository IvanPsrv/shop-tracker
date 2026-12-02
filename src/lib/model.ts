export const CHECK_KEYS = ['doku', 'zeit', 'kleid', 'rein', 'handyfrei'] as const;
export type CheckKey = (typeof CHECK_KEYS)[number];
export const CHECK_LABELS: Record<CheckKey, string> = {
  doku: 'Doku',
  zeit: 'Pünktlich',
  kleid: 'Kleidung/Schild',
  rein: 'Reinigung',
  handyfrei: 'Kein Privathandy',
};

export const TICKET_KEYS = ['neu', 'vvl', 'dsl', 'kv', 'handy', 'sonst'] as const;
export type TicketKey = (typeof TICKET_KEYS)[number];
export const TICKET_LABELS: Record<TicketKey, string> = {
  neu: 'NEU', vvl: 'VVL', dsl: 'DSL', kv: 'KV', handy: 'Handy', sonst: 'Sonstige',
};
export const ACTIVITY_KEYS = ['anrufe', 'termine', 'vvlplus'] as const;
export type ActivityKey = (typeof ACTIVITY_KEYS)[number];
export const ACTIVITY_LABELS: Record<ActivityKey, string> = {
  anrufe: 'Anrufe', termine: 'Termine vereinbart', vvlplus: 'VVL mit Zusatz',
};
export type CountKey = TicketKey | ActivityKey;
export const COUNT_KEYS: CountKey[] = [...TICKET_KEYS, ...ACTIVITY_KEYS];

export interface Day {
  ts: number;
  neu: number; vvl: number; dsl: number; kv: number; handy: number; sonst: number;
  anrufe: number; termine: number; vvlplus: number;
  /** Provision laut Live-Report; null = Schätzung */
  prov: number | null;
  checks: Record<CheckKey, boolean>;
  energy: number;
  note: string;
  frei: boolean;
}
export interface Deleted { del: true; ts: number }
export type DayRecord = Day | Deleted;
export type DayMap = Record<string, DayRecord>;

export const isDeleted = (r: DayRecord | undefined): r is Deleted => !!r && (r as Deleted).del === true;
export const liveDay = (r: DayRecord | undefined): Day | undefined => (r && !isDeleted(r) ? r : undefined);

export interface Goals { tickets: number; neu: number; vvl: number; dsl: number; kv: number; provMin: number; provMax: number }
export type Rates = Record<TicketKey, number>;
export interface Settings {
  /** Vorgabe für neue Monate */
  goals: Goals;
  rates: Rates;
  kvTicket: boolean;
  sat: boolean;
  free: number;
  /** Ziel-Quote „VVL mit Zusatz“ in Prozent, 0 = kein Ziel */
  vvlPlus: number;
  /** Prämie in € für erfüllte Basics, 0 = keine */
  bonus: number;
}
/** Ziele und Provisionssätze, die für einen bestimmten Monat gelten (Zielvereinbarung des Monats). */
export interface MonthCfg { goals: Goals; rates: Rates }
export type MonthCfgs = Record<string, MonthCfg>;

export const NOTE_MAX = 1000;

export const emptyGoals = (): Goals => ({ tickets: 0, neu: 0, vvl: 0, dsl: 0, kv: 0, provMin: 0, provMax: 0 });
export const emptyRates = (): Rates => ({ neu: 0, vvl: 0, dsl: 0, kv: 0, handy: 0, sonst: 0 });

/** Neutrale Vorgaben – jede:r trägt die eigene Zielvereinbarung ein oder übernimmt eine Team-Vorlage. */
export const defaultSettings = (): Settings => ({
  goals: emptyGoals(),
  rates: emptyRates(),
  kvTicket: true,
  sat: true,
  free: 1,
  vvlPlus: 0,
  bonus: 0,
});

/** Einstellungen mit den Zielen/Sätzen, die im Monat `ym` gelten. */
export function forMonth(s: Settings, cfgs: MonthCfgs, ym: string): Settings {
  const c = cfgs[ym];
  return c ? { ...s, goals: c.goals, rates: c.rates } : s;
}

export const emptyDay = (): Day => ({
  ts: 0,
  neu: 0, vvl: 0, dsl: 0, kv: 0, handy: 0, sonst: 0,
  anrufe: 0, termine: 0, vvlplus: 0,
  prov: null,
  checks: { doku: false, zeit: false, kleid: false, rein: false, handyfrei: false },
  energy: 0,
  note: '',
  frei: false,
});
