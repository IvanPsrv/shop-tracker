import { describe, expect, it } from 'vitest';
import { dayProv, dayTargets, estimateProv, kvPipeline, monthStats, tickets, weekdayAverages } from '../lib/calc';
import { type Day, type DayMap, defaultSettings, emptyDay, forMonth } from '../lib/model';
import { testSettings } from './fixtures';

const day = (p: Partial<Day>): Day => ({ ...emptyDay(), ts: 1, ...p });
const s = testSettings();
const allChecks = { doku: true, zeit: true, kleid: true, rein: true, handyfrei: true };

describe('Tickets & Provision', () => {
  const d = day({ neu: 1, vvl: 5, dsl: 0, kv: 2, handy: 1, sonst: 0 });
  it('Tickets inkl. KV', () => expect(tickets(d, s)).toBe(9));
  it('KV als Ticket abschaltbar', () => expect(tickets(d, { kvTicket: false })).toBe(7));
  it('Schätzung = Anzahl × Satz', () => expect(estimateProv(d, s.rates)).toBe(12 + 5 * 2 + 2 * 4 + 6));
  it('Report-Wert gewinnt, auch 0', () => {
    expect(dayProv({ ...d, prov: 37 }, s.rates)).toBe(37);
    expect(dayProv({ ...d, prov: 0 }, s.rates)).toBe(0);
    expect(dayProv({ ...d, prov: null }, s.rates)).toBe(36);
  });
});

describe('Monatsstand', () => {
  const days: DayMap = {
    '2026-12-01': day({ neu: 2, vvl: 10, kv: 1, vvlplus: 4, anrufe: 20, termine: 4, prov: 60, checks: allChecks }),
    '2026-12-02': day({ vvl: 6, kv: 1, vvlplus: 1, anrufe: 10, termine: 2, checks: { ...allChecks, zeit: false } }),
    '2026-12-03': day({ frei: true }),
    '2026-12-04': { del: true, ts: 5 },
  };
  const m = monthStats('2026-12', days, s, '2026-12-03');
  it('Summen', () => {
    expect(m.sums.tickets).toBe(2 + 10 + 1 + 6 + 1);
    expect(m.prov).toBe(60 + 6 * 2 + 4);
    expect(m.entries).toBe(3);
  });
  it('Soll & Rest pro Tag', () => {
    // 1 frei markiert in Woche 1 → verbraucht Kontingent; geplant 20, vergangen 2
    expect(m.plan.planned).toBe(20);
    expect(m.plan.elapsed).toBe(2);
    const neu = m.goals.find((g) => g.key === 'neu')!;
    expect(neu.soll).toBeCloseTo(1.5);
    expect(neu.behind).toBe(false);
    expect(neu.rest).toBe(13);
    expect(neu.perDay).toBe(0.8); // 13 / 18 aufgerundet
    expect(m.goals.find((g) => g.key === 'dsl')!.behind).toBe(true);
  });
  it('Provision hinter Soll + Hinweis', () => {
    expect(m.provBehind).toBe(true); // 76 < 800 × 0,1
    expect(m.provHint).toBe('noch 724 € bis Minimum · 41 € pro Tag');
  });
  it('VVL+-Quote gegen einstellbares Ziel, Rückruf-Kette, Basics', () => {
    expect(m.vvlPlusQuote).toBeCloseTo(5 / 16);
    expect(m.vvlPlusBehind).toBe(false); // 31 % ≥ 30 %
    expect(monthStats('2026-12', days, { ...s, vvlPlus: 40 }, '2026-12-03').vvlPlusBehind).toBe(true);
    expect(monthStats('2026-12', days, { ...s, vvlPlus: 0 }, '2026-12-03').vvlPlusTarget).toBeNull();
    expect(m.chain.showRate).toBeCloseTo(2 / 6);
    expect(m.chain.callsPerKv).toBe(15);
    expect(m.chain.kvMissing).toBe(18);
    expect(m.chain.callsPerDayNeeded).toBe(15); // 15 × 18 / 18
    expect(m.basics).toMatchObject({ counted: 2, allFive: 1, doku: 2 });
  });
  it('Wochentags-Schnitt ohne freie Tage', () => {
    const w = weekdayAverages(days, () => s);
    expect(w[1]).toMatchObject({ dow: 2, n: 1, tickets: 13, prov: 60 });
    expect(w[3].n).toBe(0); // Do: frei
  });
  it('ohne Ziele: keine Zielzeilen, kein Hinweis, nichts rot', () => {
    const z = monthStats('2026-12', days, defaultSettings(), '2026-12-03');
    expect(z.goals).toEqual([]);
    expect(z.provHint).toBe('');
    expect(z.provBehind).toBe(false);
  });
});

describe('Hochrechnung', () => {
  const vvl = (n: number) => day({ vvl: n });
  it('Tag mit freier Kapazität: Stand + Ø × Tage ab morgen', () => {
    const days = { '2026-12-01': vvl(10), '2026-12-02': vvl(10), '2026-12-03': vvl(10), '2026-12-04': vvl(4) };
    const m = monthStats('2026-12', days, s, '2026-12-04');
    // vergangen 3, Ø 10, noch 17 Tage inkl. heute → 16 ab morgen
    expect(m.goals.find((g) => g.key === 'tickets')!.forecast).toBe(34 + 10 * 16);
    expect(m.provForecast).toBe(34 * 2 + 20 * 16);
  });
  it('Zusatztag (Wochenkontingent schon verbraucht) zählt nicht als Plan-Tag', () => {
    const days = { '2026-12-01': vvl(10), '2026-12-02': vvl(10), '2026-12-03': vvl(10), '2026-12-04': vvl(4), '2026-12-05': vvl(2) };
    const m = monthStats('2026-12', days, s, '2026-12-05');
    expect(m.plan.elapsed).toBe(4);
    expect(m.goals.find((g) => g.key === 'tickets')!.forecast).toBe(36 + 8.5 * 16);
  });
  it('erst ab 3 Arbeitstagen und nur im laufenden Monat', () => {
    expect(monthStats('2026-12', { '2026-12-01': vvl(9) }, s, '2026-12-03').provForecast).toBeNull();
    expect(monthStats('2026-11', {}, s, '2026-12-03').provForecast).toBeNull();
  });
});

describe('Tagesziel', () => {
  const days = {
    '2026-12-01': day({ vvl: 10, kv: 1 }),
    '2026-12-02': day({ vvl: 10, kv: 1 }),
    '2026-12-03': day({ vvl: 10, kv: 1 }),
  };
  it('verteilt den Rest auf heute + verbleibende Arbeitstage', () => {
    const t = dayTargets('2026-12-04', days, s)!;
    // vorher: 33 Tickets, 30 VVL, 3 KV, 72 €; verbleibend 17 Tage inkl. heute
    expect(t.map((x) => [x.key, x.target])).toEqual([
      ['tickets', 7], ['neu', 1], ['vvl', 3], ['dsl', 1], ['kv', 1], ['prov', 43],
    ]);
  });
  it('nach dem Minimum zählt das Provisionsziel', () => {
    const rich = { ...days, '2026-12-02': day({ vvl: 10, kv: 1, prov: 900 }) };
    const t = dayTargets('2026-12-04', rich, s)!;
    expect(t.find((x) => x.key === 'prov')!.target).toBe(Math.ceil((1200 - (24 + 900 + 24)) / 17));
  });
  it('kein Tagesziel an Sonn-/Feiertagen, freien Tagen oder ohne Ziele', () => {
    expect(dayTargets('2026-12-06', days, s)).toBeNull();
    expect(dayTargets('2026-12-25', days, s)).toBeNull();
    expect(dayTargets('2026-12-04', { ...days, '2026-12-04': day({ frei: true }) }, s)).toBeNull();
    expect(dayTargets('2026-12-04', days, defaultSettings())).toBeNull();
  });
  it('letzter Arbeitstag bekommt immer ein Ziel (auch wenn das Wochenkontingent aufgebraucht ist)', () => {
    const full = { '2026-12-28': day({ vvl: 1 }), '2026-12-29': day({ vvl: 1 }), '2026-12-30': day({ vvl: 1 }) };
    const t = dayTargets('2026-12-31', full, s)!;
    expect(t.find((x) => x.key === 'vvl')!.target).toBe(80 - 3);
  });
});

describe('Monatsziele bleiben pro Monat erhalten', () => {
  it('forMonth nimmt die festgeschriebenen Ziele des Monats', () => {
    const dez = { goals: { ...s.goals, tickets: 111 }, rates: { ...s.rates, neu: 99 } };
    const eff = forMonth(s, { '2026-12': dez }, '2026-12');
    expect(eff.goals.tickets).toBe(111);
    expect(eff.rates.neu).toBe(99);
    expect(eff.sat).toBe(s.sat);
    expect(forMonth(s, { '2026-12': dez }, '2027-01').goals.tickets).toBe(150);
  });
});

describe('KV-Fenster', () => {
  it('Termine der letzten 7 Tage × Erscheinungsquote', () => {
    const days = {
      '2026-11-20': day({ termine: 4, kv: 2 }),
      '2026-11-28': day({ termine: 5 }),
      '2026-12-01': day({ termine: 4, kv: 1 }),
      '2026-12-02': day({ termine: 2, kv: 1 }),
    };
    const p = kvPipeline(days, '2026-12-03');
    expect(p.termine7).toBe(11);
    expect(p.rate).toBeCloseTo(4 / 15);
    expect(p.expected).toBe(3);
  });
  it('Quote erst ab 5 Terminen', () => {
    expect(kvPipeline({ '2026-12-01': day({ termine: 3, kv: 1 }) }, '2026-12-02').expected).toBeNull();
  });
});
