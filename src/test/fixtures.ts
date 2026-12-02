import type { Settings } from '../lib/model';

/** Fiktive Testwerte (keine echte Zielvereinbarung). */
export const testSettings = (): Settings => ({
  goals: { tickets: 150, neu: 15, vvl: 80, dsl: 8, kv: 20, provMin: 800, provMax: 1200 },
  rates: { neu: 12, vvl: 2, dsl: 8, kv: 4, handy: 6, sonst: 1 },
  kvTicket: true,
  sat: true,
  free: 1,
  vvlPlus: 30,
  bonus: 100,
});
