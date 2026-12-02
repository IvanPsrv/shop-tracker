import { type Day, type Settings, defaultSettings, emptyDay } from '../lib/model';

/** Fiktive Testwerte (keine echte Zielvereinbarung). */
export const testSettings = (): Settings => ({
  ...defaultSettings(),
  goals: { tickets: 150, neu: 15, vvl: 80, dsl: 8, kv: 20, provMin: 800, provMax: 1200 },
  rates: { neu: 12, vvl: 2, dsl: 8, kv: 4, handy: 6, sonst: 1 },
  sat: true,
  free: 1,
  vvlPlus: 30,
  bonus: 100,
});

const CNT = new Set(['neu', 'vvl', 'dsl', 'kv', 'handy', 'sonst']);
/** Testtag: Kategorie-Felder (neu, vvl, …) landen in cnt. */
export function day(p: Partial<Omit<Day, 'cnt'>> & Record<string, unknown> = {}): Day {
  const d: Day = { ...emptyDay(), ts: 1 };
  for (const [k, v] of Object.entries(p)) {
    if (CNT.has(k)) { if ((v as number) > 0) d.cnt[k] = v as number; } else (d as unknown as Record<string, unknown>)[k] = v;
  }
  return d;
}
