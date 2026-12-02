import { describe, expect, it } from 'vitest';
import { addDays, dow, easter, fmtRange, holidaysFor, holidaysNI, isValidKey, isWorkday, monthPlan, periodKeys, periodOf, periodRange } from '../lib/dates';

describe('Ostern & Feiertage', () => {
  it('Ostern 2026 = 05.04.', () => expect(easter(2026)).toBe('2026-04-05'));
  it.each([[2024, '2024-03-31'], [2025, '2025-04-20'], [2027, '2027-03-28'], [2030, '2030-04-21'], [2038, '2038-04-25']])('Ostern %i', (y, k) => expect(easter(y)).toBe(k));
  it('Feiertage Niedersachsen 2026', () => {
    expect([...holidaysNI(2026).keys()].sort()).toEqual([
      '2026-01-01', '2026-04-03', '2026-04-06', '2026-05-01', '2026-05-14', '2026-05-25',
      '2026-10-03', '2026-10-31', '2026-12-25', '2026-12-26',
    ]);
  });
  it('kein Fronleichnam / Buß- und Bettag in NI', () => {
    expect(holidaysNI(2026).has('2026-06-04')).toBe(false);
    expect(holidaysNI(2026).has('2026-11-18')).toBe(false);
  });
});

describe('Datum', () => {
  it('Wochentag & Addition über Monats-/Jahresgrenzen', () => {
    expect(dow('2026-12-02')).toBe(3);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30'); // Zeitumstellung
  });
  it('validiert Datumsformat', () => {
    expect(isValidKey('2026-12-02')).toBe(true);
    expect(isValidKey('2026-02-30')).toBe(false);
    expect(isValidKey('2026-2-3')).toBe(false);
    expect(isValidKey(20261202)).toBe(false);
  });
  it('Sonntag/Feiertag ist kein Arbeitstag, Samstag optional', () => {
    expect(isWorkday('2026-12-06', true, 'NI')).toBe(false);
    expect(isWorkday('2026-12-25', true, 'NI')).toBe(false);
    expect(isWorkday('2026-12-05', true, 'NI')).toBe(true);
    expect(isWorkday('2026-12-05', false, 'NI')).toBe(false);
  });
});

describe('Arbeitstage & Soll', () => {
  const none = new Set<string>();
  it('Dezember 2026: 25 Arbeitstage Mo–Sa ohne Feiertage', () => {
    expect(monthPlan('2026-12', { sat: true, free: 0, state: 'NI' }, none, '2026-12-01').rawWorkdays).toBe(25);
    expect(monthPlan('2026-12', { sat: true, free: 0, state: 'NI' }, none, '2026-12-01').planned).toBe(25);
  });
  it('Dezember 2026 mit 1 freiem Tag/Woche (anteilig): 20', () => {
    const p = monthPlan('2026-12', { sat: true, free: 1, state: 'NI' }, none, '2026-12-01');
    expect(p.weeks.map((w) => w.quota)).toEqual([1, 1, 1, 1, 1]);
    expect(p.planned).toBe(20);
  });
  it('Teilwoche mit 2 Shop-Tagen bekommt kein Kontingent (Jan 2027: Fr 1. Feiertag, Sa 2.)', () => {
    const p = monthPlan('2027-01', { sat: true, free: 1, state: 'NI' }, none, '2027-01-01');
    expect(p.weeks[0].shopDays).toBe(2);
    expect(p.weeks[0].quota).toBe(0);
    expect(p.weeks[0].workdays).toBe(1);
  });
  it('markierte freie Tage verbrauchen das Kontingent, zusätzliche ziehen ab', () => {
    const one = monthPlan('2026-12', { sat: true, free: 1, state: 'NI' }, new Set(['2026-12-08']), '2026-12-01');
    expect(one.planned).toBe(20);
    const two = monthPlan('2026-12', { sat: true, free: 1, state: 'NI' }, new Set(['2026-12-08', '2026-12-09']), '2026-12-01');
    expect(two.planned).toBe(19);
    // Markierung auf Sonntag zählt nicht
    expect(monthPlan('2026-12', { sat: true, free: 1, state: 'NI' }, new Set(['2026-12-13']), '2026-12-01').planned).toBe(20);
  });
  it('Soll-Anteil: vergangene Arbeitstage vor heute', () => {
    const p = monthPlan('2026-12', { sat: true, free: 1, state: 'NI' }, none, '2026-12-02');
    expect(p.elapsed).toBe(1);
    expect(p.remaining).toBe(19);
    expect(p.fraction).toBeCloseTo(1 / 20);
    // Woche 1 ist voll vergangen: 5 Tage gearbeitet, aber nur 4 geplant -> gedeckelt
    const q = monthPlan('2026-12', { sat: true, free: 1, state: 'NI' }, none, '2026-12-07');
    expect(q.elapsed).toBe(4);
  });
  it('vergangener / zukünftiger Monat', () => {
    expect(monthPlan('2026-11', { sat: true, free: 1, state: 'NI' }, none, '2026-12-02').fraction).toBe(1);
    expect(monthPlan('2027-01', { sat: true, free: 1, state: 'NI' }, none, '2026-12-02').fraction).toBe(0);
  });
  it('ohne Samstag: Dezember 2026 hat 22 Arbeitstage Mo–Fr (23 minus 25.12.)', () => {
    expect(monthPlan('2026-12', { sat: false, free: 0, state: 'NI' }, none, '2026-12-01').rawWorkdays).toBe(22);
  });
});

describe('Feiertage nach Bundesland', () => {
  const NI = 'NI' as const;
  it('Fronleichnam 2026 (04.06.) nur in BW, BY, HE, NW, RP, SL', () => {
    for (const st of ['BW', 'BY', 'HE', 'NW', 'RP', 'SL'] as const) expect(holidaysFor(2026, st).get('2026-06-04')).toBe('Fronleichnam');
    for (const st of ['NI', 'BE', 'SN', 'HH'] as const) expect(holidaysFor(2026, st).has('2026-06-04')).toBe(false);
  });
  it('Buß- und Bettag (18.11.2026) nur in Sachsen', () => {
    expect(holidaysFor(2026, 'SN').get('2026-11-18')).toBe('Buß- und Bettag');
    expect(holidaysFor(2025, 'SN').get('2025-11-19')).toBe('Buß- und Bettag');
    expect(holidaysFor(2026, 'BY').has('2026-11-18')).toBe(false);
  });
  it('weitere Landesfeiertage', () => {
    expect(holidaysFor(2026, 'BY').has('2026-01-06')).toBe(true);
    expect(holidaysFor(2026, NI).has('2026-01-06')).toBe(false);
    expect(holidaysFor(2026, 'BE').has('2026-03-08')).toBe(true);
    expect(holidaysFor(2026, 'MV').has('2026-03-08')).toBe(true);
    expect(holidaysFor(2026, 'TH').has('2026-09-20')).toBe(true);
    expect(holidaysFor(2026, 'SL').has('2026-08-15')).toBe(true);
    expect(holidaysFor(2026, 'NW').has('2026-10-31')).toBe(false);
    expect(holidaysFor(2026, 'NW').has('2026-11-01')).toBe(true);
    expect(holidaysFor(2017, 'NW').has('2017-10-31')).toBe(true); // 500 Jahre Reformation
    expect(holidaysFor(2016, NI).has('2016-10-31')).toBe(false);
  });
  it('November 2026: NI 25, SN 24, BW 25 Arbeitstage (Allerheiligen ist Sonntag)', () => {
    const none = new Set<string>();
    expect(monthPlan('2026-11', { sat: true, free: 0, state: 'NI' }, none, '2026-11-01').rawWorkdays).toBe(25);
    expect(monthPlan('2026-11', { sat: true, free: 0, state: 'SN' }, none, '2026-11-01').rawWorkdays).toBe(24);
    expect(monthPlan('2026-11', { sat: true, free: 0, state: 'BW' }, none, '2026-11-01').rawWorkdays).toBe(25);
    expect(isWorkday('2026-11-18', true, 'SN')).toBe(false);
  });
});

describe('Abrechnungszeitraum', () => {
  it('Kalendermonat bei Start 1', () => {
    expect(periodRange('2026-12', 1)).toEqual(['2026-12-01', '2026-12-31']);
    expect(periodOf('2026-12-31', 1)).toBe('2026-12');
    expect(fmtRange('2026-12', 1)).toBe('');
  });
  it('Start 26: Dezember = 26.11.–25.12., Tage ab dem 26. gehören zum Folgemonat', () => {
    expect(periodRange('2026-12', 26)).toEqual(['2026-11-26', '2026-12-25']);
    expect(periodKeys('2026-12', 26)).toHaveLength(30);
    expect(periodOf('2026-12-25', 26)).toBe('2026-12');
    expect(periodOf('2026-12-26', 26)).toBe('2027-01');
    expect(periodOf('2026-11-26', 26)).toBe('2026-12');
    expect(fmtRange('2026-12', 26)).toBe('26.11.–25.12.');
    expect(periodRange('2027-03', 26)).toEqual(['2027-02-26', '2027-03-25']);
  });
  it('Arbeitstage über die Monatsgrenze', () => {
    const p = monthPlan('2026-12', { sat: true, free: 0, state: 'NI', periodStart: 26 }, new Set(), '2026-11-26');
    expect(p.rawWorkdays).toBe(25); // 4 im November + 21 im Dezember (25.12. Feiertag)
    expect(p.weeks[0].keys[0]).toBe('2026-11-26');
  });
});
