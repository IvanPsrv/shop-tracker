import { describe, expect, it } from 'vitest';
import { dayProv, dayTargets, estimateProv, kvPipeline, monthStats, tickets, weekdayAverages } from '../lib/calc';
import { type DayMap, dayHours, defaultSettings, forMonth, shiftHours } from '../lib/model';
import { day, testSettings } from './fixtures';

const s = testSettings();
const allChecks = { doku: true, zeit: true, kleid: true, rein: true, handyfrei: true };

describe('Tickets & Provision', () => {
  const d = day({ neu: 1, vvl: 5, dsl: 0, kv: 2, handy: 1, sonst: 0 });
  it('Tickets inkl. KV', () => expect(tickets(d, s)).toBe(9));
  it('KV als Ticket abschaltbar', () => expect(tickets(d, { cats: s.cats.map((c) => (c.id === 'kv' ? { ...c, ticket: false } : c)) })).toBe(7));
  it('Schätzung = Anzahl × Satz', () => expect(estimateProv(d, s)).toBe(12 + 5 * 2 + 2 * 4 + 6));
  it('Report-Wert gewinnt, auch 0', () => {
    expect(dayProv({ ...d, prov: 37 }, s)).toBe(37);
    expect(dayProv({ ...d, prov: 0 }, s)).toBe(0);
    expect(dayProv({ ...d, prov: null }, s)).toBe(36);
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
    expect(m.basics).toMatchObject({ counted: 2, allDone: 1 });
    expect(m.basics.perCheck.doku).toBe(2);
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
    const p = kvPipeline(days, '2026-12-03', s);
    expect(p.termine7).toBe(11);
    expect(p.rate).toBeCloseTo(4 / 15);
    expect(p.expected).toBe(3);
  });
  it('Quote erst ab 5 Terminen', () => {
    expect(kvPipeline({ '2026-12-01': day({ termine: 3, kv: 1 }) }, '2026-12-02', s).expected).toBeNull();
  });
});

describe('Eigene Kategorien, Basics und Zeitraum', () => {
  const custom = {
    ...testSettings(),
    cats: [
      { id: 'vvl', label: 'Verlängerung', ticket: true },
      { id: 'c_zubehoer', label: 'Zubehör', ticket: false },
      { id: 'c_versicherung', label: 'Versicherung', ticket: true },
    ],
    basics: [{ id: 'b_kasse', label: 'Kasse gezählt' }],
    goals: { tickets: 0, provMin: 0, provMax: 0, c_versicherung: 10, c_zubehoer: 5 },
    rates: { vvl: 2, c_zubehoer: 3, c_versicherung: 5 },
  };
  const d = day({ vvl: 2, cnt: { vvl: 2, c_zubehoer: 4, c_versicherung: 1, neu: 9 }, checks: { b_kasse: true } });
  it('Nicht-Ticket-Kategorie zählt zur Provision, nicht zu den Tickets; gelöschte Kategorien werden ignoriert', () => {
    expect(tickets(d, custom)).toBe(3);
    expect(estimateProv(d, custom)).toBe(2 * 2 + 4 * 3 + 5);
  });
  it('Ziele pro Kategorie, ohne VVL-/KV-Sonderauswertung wenn nicht vorhanden', () => {
    const m = monthStats('2026-12', { '2026-12-01': d }, custom, '2026-12-02');
    expect(m.goals.map((g) => [g.key, g.label, g.ist])).toEqual([['c_zubehoer', 'Zubehör', 4], ['c_versicherung', 'Versicherung', 1]]);
    expect(m.basics).toMatchObject({ counted: 1, allDone: 1, perCheck: { b_kasse: 1 } });
    const t = dayTargets('2026-12-02', { '2026-12-01': d }, custom)!;
    expect(t.map((x) => x.key)).toEqual(['c_zubehoer', 'c_versicherung']);
  });
  it('Abrechnungszeitraum ab dem 26.: Tage im November zählen zum Dezember', () => {
    const ps = { ...s, periodStart: 26 };
    const days = { '2026-11-27': day({ vvl: 5 }), '2026-12-26': day({ vvl: 7 }) };
    expect(monthStats('2026-12', days, ps, '2026-12-01').sums.cnt.vvl).toBe(5);
    expect(monthStats('2027-01', days, ps, '2026-12-27').sums.cnt.vvl).toBe(7);
    expect(monthStats('2027-01', days, ps, '2026-12-27').isCurrent).toBe(true);
  });
  it('Bundesland: Fronleichnam ist in Bayern kein Arbeitstag', () => {
    expect(dayTargets('2026-06-04', {}, { ...s, state: 'BY' })).toBeNull();
    expect(dayTargets('2026-06-04', {}, s)).not.toBeNull();
  });
});

describe('Tarife und PUSH', () => {
  const base = testSettings();
  const st = {
    ...base,
    cats: [
      { id: 'neu', label: 'NEU', ticket: true, tariffs: [{ id: 't_tarif_a', label: 'Tarif A' }, { id: 't_tarif_b', label: 'Tarif B' }] },
      { id: 'dsl', label: 'DSL', ticket: true },
      { id: 'c_wv', label: 'Wiedervorlage', ticket: false },
    ],
    goals: { tickets: 0, provMin: 0, provMax: 0, neu: 3, dsl: 1 },
    rates: { neu: 12, dsl: 8, 'push.neu': 25, 'push.dsl': 70 },
  };
  const d1 = day({ cnt: { t_tarif_a: 2, t_tarif_b: 1, neu: 1, c_wv: 5 } });
  it('Kategorie = Tarife + ohne Tarif erfasst; Tarif-Summen getrennt', () => {
    expect(tickets(d1, st)).toBe(4);
    expect(estimateProv(d1, st)).toBe(48);
    const m = monthStats('2026-12', { '2026-12-01': d1 }, st, '2026-12-02');
    expect(m.sums.cnt.neu).toBe(4);
    expect(m.sums.tar).toEqual({ t_tarif_a: 2, t_tarif_b: 1 });
  });
  it('PUSH gesperrt, solange nicht alle Ziele erreicht sind', () => {
    const m = monthStats('2026-12', { '2026-12-01': d1 }, st, '2026-12-02');
    expect(m.push!.unlocked).toBe(false);
    expect(m.push!.bonus).toBe(0);
    expect(m.push!.gates.map((g) => [g.key, g.done])).toEqual([['neu', true], ['dsl', false]]);
    expect(m.prov).toBe(48);
  });
  it('freigeschaltet: Variante „über dem Ziel“ und „alle Abschlüsse“', () => {
    const days = { '2026-12-01': d1, '2026-12-02': day({ dsl: 2 }) };
    const above = monthStats('2026-12', days, st, '2026-12-03');
    expect(above.push!.unlocked).toBe(true);
    // NEU: 4 − 3 = 1 × (25 − 12) = 13; DSL: 2 − 1 = 1 × (70 − 8) = 62
    expect(above.push!.bonus).toBe(75);
    expect(above.prov).toBe(48 + 16 + 75);
    const all = monthStats('2026-12', days, { ...st, pushMode: 'all' as const }, '2026-12-03');
    expect(all.push!.bonus).toBe(4 * 13 + 2 * 62);
  });
  it('ohne PUSH-Sätze keine PUSH-Auswertung', () => {
    expect(monthStats('2026-12', {}, s, '2026-12-02').push).toBeNull();
  });
});

describe('Stunden', () => {
  it('Netto-Stunden aus Von/Bis/Pause', () => {
    expect(shiftHours('09:00', '18:30', 60)).toBe(8.5);
    expect(shiftHours('09:00', '', 0)).toBe(0);
    expect(shiftHours('18:00', '09:00', 0)).toBe(0);
    expect(dayHours(day({ start: '09:00', end: '17:00', frei: true }))).toBe(0);
  });
  it('€ pro Stunde, Tickets pro Stunde, Stundenkonto', () => {
    const st = { ...s, hours: { week: 40, start: '', end: '', pause: 0 } }; // Mo–Sa, 1 frei → 5 Tage → 8 h Soll
    const days = {
      '2026-12-01': day({ vvl: 10, prov: 90, start: '09:00', end: '18:30', pause: 30 }), // 9 h
      '2026-12-02': day({ vvl: 6, prov: 30, start: '10:00', end: '16:00' }),               // 6 h
      '2026-12-03': day({ vvl: 4, prov: 50 }),                                              // ohne Zeit
    };
    const h = monthStats('2026-12', days, st, '2026-12-04').hours;
    expect(h.total).toBe(15);
    expect(h.days).toBe(2);
    expect(h.provPerHour).toBe(8);
    expect(h.ticketsPerHour).toBeCloseTo(16 / 15);
    expect(h.perDay).toBe(8);
    expect(h.saldo).toBe(-1);
    expect(monthStats('2026-12', days, s, '2026-12-04').hours.saldo).toBeNull();
  });
});
