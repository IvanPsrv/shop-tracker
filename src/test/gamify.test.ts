import { describe, expect, it } from 'vitest';
import { celebrations, dayResult, records, streak, type Ctx } from '../lib/gamify';
import { coach } from '../lib/coach';
import { periodOf } from '../lib/dates';
import type { DayMap } from '../lib/model';
import { day, testSettings } from './fixtures';

const s = { ...testSettings(), goals: { tickets: 100, provMin: 0, provMax: 0, neu: 0, vvl: 0, dsl: 0, kv: 0 } };
const ctx: Ctx = { sFor: () => s, period: (k) => periodOf(k, 1) };
// Dezember 2026: 20 geplante Arbeitstage → Ticket-Tagesziel am 1.12. = 5

describe('Serie (Streak)', () => {
  it('Tagesziel erreicht / verfehlt / neutral', () => {
    expect(dayResult('2026-12-01', { '2026-12-01': day({ vvl: 5 }) }, s)).toBe('hit');
    expect(dayResult('2026-12-01', { '2026-12-01': day({ vvl: 4 }) }, s)).toBe('miss');
    expect(dayResult('2026-12-01', {}, s)).toBe('skip');
    expect(dayResult('2026-12-06', { '2026-12-06': day({ vvl: 9 }) }, s)).toBe('skip'); // Sonntag
  });
  it('zählt Arbeitstage in Folge; Sonntag und Tage ohne Eintrag unterbrechen nicht, verfehlte Tage schon', () => {
    const days: DayMap = {
      '2026-12-01': day({ vvl: 2 }),  // verfehlt
      '2026-12-02': day({ vvl: 8 }),
      '2026-12-03': day({ vvl: 8 }),
      // 04.12. kein Eintrag
      '2026-12-05': day({ vvl: 8 }),
      '2026-12-07': day({ vvl: 1 }),  // heute, noch nicht geschafft
    };
    const r = streak(days, ctx, '2026-12-07');
    expect(r).toEqual({ current: 3, todayDone: false, best: 3 });
    const done = streak({ ...days, '2026-12-07': day({ vvl: 9 }) }, ctx, '2026-12-07');
    expect(done.current).toBe(4);
    expect(done.todayDone).toBe(true);
  });
});

describe('Rekorde & Meilensteine', () => {
  it('beste Tage und bester Monat', () => {
    const r = records({ '2026-11-10': day({ vvl: 12 }), '2026-12-01': day({ vvl: 3, prov: 99 }) }, ctx, '2026-12-02');
    expect(r.dayTickets).toEqual({ k: '2026-11-10', n: 12 });
    expect(r.dayProv).toEqual({ k: '2026-12-01', v: 99 });
    expect(r.monthProv!.ym).toBe('2026-12');
  });
  it('Tagesziel geknackt löst genau beim Überschreiten aus', () => {
    const before = { '2026-12-01': day({ vvl: 4 }) };
    const after = { '2026-12-01': day({ vvl: 5 }) };
    expect(celebrations(before, after, '2026-12-01', ctx, '2026-12-01').map((c) => c.kind)).toEqual(['day']);
    expect(celebrations(after, { '2026-12-01': day({ vvl: 6 }) }, '2026-12-01', ctx, '2026-12-01')).toEqual([]);
  });
  it('Monatsziel einer Kategorie und PUSH haben Vorrang', () => {
    const st = { ...s, goals: { ...s.goals, tickets: 0, dsl: 2 }, rates: { ...s.rates, 'push.dsl': 50 } };
    const c2: Ctx = { ...ctx, sFor: () => st };
    const ev = celebrations({ '2026-12-01': day({ dsl: 1 }) }, { '2026-12-01': day({ dsl: 2 }) }, '2026-12-01', c2, '2026-12-01');
    expect(ev.map((e) => e.kind)).toEqual(['push', 'goal']);
  });
  it('neuer Tagesrekord erst mit etwas Verlauf', () => {
    const hist: DayMap = Object.fromEntries(['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'].map((k) => [k, day({ vvl: 6 })]));
    const ev = celebrations({ ...hist, '2026-12-01': day({ vvl: 6 }) }, { ...hist, '2026-12-01': day({ vvl: 7 }) }, '2026-12-01', ctx, '2026-12-01');
    expect(ev.map((e) => e.kind)).toContain('record');
  });
});

describe('Coach', () => {
  const at = (h: number) => new Date(2026, 11, 1, h);
  it('morgens ohne Abschluss: Begrüßung + Tagesziel', () => {
    const c = coach('2026-12-01', {}, s, '2026-12', at(9));
    expect(c.title).toBe('Guten Morgen!');
    expect(c.text).toContain('Heute sind 5 Tickets dran.');
    expect(c.ticketsNeed).toBe(5);
  });
  it('kurz vor dem Ziel', () => {
    expect(coach('2026-12-01', { '2026-12-01': day({ vvl: 4 }) }, s, '2026-12', at(14)).title).toBe('Nur noch 1 Ticket!');
  });
  it('geschafft', () => {
    const c = coach('2026-12-01', { '2026-12-01': day({ vvl: 6 }) }, s, '2026-12', at(18));
    expect(c.title).toBe('Tagesziel geschafft! 🎉');
    expect(c.tone).toBe('good');
  });
  it('frei, Sonntag, Feiertag, ohne Ziele', () => {
    expect(coach('2026-12-01', { '2026-12-01': day({ frei: true }) }, s, '2026-12').tone).toBe('calm');
    expect(coach('2026-12-25', {}, s, '2026-12').title).toBe('1. Weihnachtstag');
    expect(coach('2026-12-01', {}, testSettings(), '2026-12').ticketsNeed).not.toBeNull();
    const none = { ...s, goals: { tickets: 0, provMin: 0, provMax: 0 } };
    expect(coach('2026-12-01', {}, none, '2026-12').text).toContain('Monatsziele');
  });
  it('PUSH-Hinweis, wenn nur noch wenig fehlt', () => {
    const st = { ...s, goals: { ...s.goals, dsl: 3 }, rates: { ...s.rates, 'push.dsl': 50 } };
    const c = coach('2026-12-01', { '2026-12-01': day({ vvl: 2, dsl: 1 }) }, st, '2026-12', at(12));
    expect(c.text).toContain('Bis PUSH fehlen noch: 2 DSL.');
  });
});

describe('Prämien-Check & Engpass', () => {
  const s = testSettings();
  it('meldet Arbeitstage mit offenen Basics und nicht erfasste Tage ab dem ersten Eintrag', async () => {
    const { basicsGaps } = await import('../lib/calc');
    const all = Object.fromEntries(s.basics.map((b) => [b.id, true]));
    const days = {
      '2026-12-01': day({ vvl: 2, checks: all }),
      // 02.12. fehlt ganz
      '2026-12-03': day({ vvl: 1, checks: { ...all, [s.basics[0].id]: false } }),
      '2026-12-04': day({ frei: true }),
    };
    const g = basicsGaps('2026-12', days, s, '2026-12-07');
    expect(g.map((x) => x.k)).toEqual(['2026-12-02', '2026-12-03', ...(s.sat ? ['2026-12-05'] : [])]);
    expect(g[0].unrecorded).toBe(true);
    expect(g[1].missing).toEqual([s.basics[0].label]);
    // heute zählt noch nicht, vor dem ersten Eintrag auch nicht
    expect(basicsGaps('2026-12', days, s, '2026-12-01')).toEqual([]);
  });
  it('findet das Ziel, das beim aktuellen Tempo am ehesten verfehlt wird', async () => {
    const { bottleneck, monthStats } = await import('../lib/calc');
    const days = Object.fromEntries(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map((k) => [k, day({ neu: 1, vvl: 6, kv: 2, dsl: 0 })]));
    const m = monthStats('2026-12', days, s, '2026-12-07');
    const b = bottleneck(m);
    expect(b?.row.key).toBe('dsl');
    expect(b!.pace).toBeLessThan(1);
  });
});
