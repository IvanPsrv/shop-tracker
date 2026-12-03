import { describe, expect, it } from 'vitest';
import { decodeTemplate, encodeTemplate, templateMessage } from '../lib/template';
import { testSettings } from './fixtures';

describe('Team-Vorlage', () => {
  it('Roundtrip – auch mitten in einer weitergeleiteten Nachricht', () => {
    const s = testSettings();
    const code = encodeTemplate(s);
    expect(code).toMatch(/^ST1\.[A-Za-z0-9_-]+$/);
    expect(decodeTemplate(code)).toEqual(s);
    const msg = templateMessage(code, 'https://example.org/shop-tracker/');
    expect(msg).toContain('https://example.org/shop-tracker/');
    expect(decodeTemplate(`Weitergeleitet:\n${msg}\nGruß`)).toEqual(s);
  });
  it('Kommazahlen bleiben erhalten', () => {
    const s = { ...testSettings(), rates: { ...testSettings().rates, vvl: 1.5 } };
    expect(decodeTemplate(encodeTemplate(s)).rates.vvl).toBe(1.5);
  });
  it('ungültige Codes werden abgelehnt', () => {
    expect(() => decodeTemplate('Hallo')).toThrow('Kein Vorlagen-Code');
    expect(() => decodeTemplate('ST1.%%%%%%%%%%')).toThrow('Kein Vorlagen-Code');
    expect(() => decodeTemplate('ST1.AAAAAAAAAAAA')).toThrow('beschädigt');
  });
  it('Werte werden geprüft (negativ → 0, VVL+ max. 100 %)', () => {
    const evil = 'ST1.' + btoa(JSON.stringify({ g: { tickets: -3, neu: 'x' }, r: { neu: 5 }, k: 'ja', s: false, f: 9, v: 250, b: -1 }));
    const s = decodeTemplate(evil.replace(/=+$/, ''));
    expect(s.goals.tickets).toBe(0);
    expect(s.goals.neu).toBe(0);
    expect(s.rates.neu).toBe(5);
    expect(s.cats.every((c) => c.ticket)).toBe(true); // k: 'ja' ist kein false
    expect(s.sat).toBe(false);
    expect(s.free).toBe(6);
    expect(s.vvlPlus).toBe(100);
    expect(s.bonus).toBe(0);
  });
});

describe('Team-Vorlage mit Kategorien', () => {
  it('Roundtrip mit eigenen Kategorien, Umlauten, Basics, Bundesland, Zeitraum', () => {
    const s = { ...testSettings(), state: 'BY' as const, periodStart: 26,
      cats: [{ id: 'c_zubehoer', label: 'Zubehör', ticket: false }, { id: 'vvl', label: 'VVL', ticket: true }],
      basics: [{ id: 'b_kasse', label: 'Kasse gezählt' }] };
    expect(decodeTemplate(encodeTemplate(s))).toEqual(s);
  });
  it('alter Code (ohne Kategorien) ergibt die bisherigen Kategorien', () => {
    const old = 'ST1.' + btoa(JSON.stringify({ g: { tickets: 200, kv: 30 }, r: { neu: 10 }, k: false, s: true, f: 1, v: 33, b: 200 })).replace(/=+$/, '');
    const s = decodeTemplate(old);
    expect(s.cats.map((c) => c.label)).toEqual(['NEU', 'VVL', 'DSL', 'KV', 'Handy', 'Sonstige']);
    expect(s.cats.find((c) => c.id === 'kv')!.ticket).toBe(false);
    expect(s.basics).toHaveLength(5);
    expect(s.state).toBe('NI');
    expect(s.periodStart).toBe(1);
    expect(s.goals.tickets).toBe(200);
  });
});

describe('Team-Vorlage mit Tarifen und PUSH', () => {
  it('Roundtrip', () => {
    const s = { ...testSettings(), pushMode: 'all' as const,
      cats: [{ id: 'neu', label: 'NEU', ticket: true, tariffs: [{ id: 't_tarif_a', label: 'Tarif A 5 GB' }] }, { id: 'vvl', label: 'VVL', ticket: true }],
      rates: { neu: 12, vvl: 2, 'push.neu': 25 } };
    expect(decodeTemplate(encodeTemplate(s))).toEqual(s);
  });
});

describe('Team-Vorlage ohne persönliche Arbeitszeit', () => {
  it('Stunden werden nicht geteilt', () => {
    const s = { ...testSettings(), hours: { week: 38, start: '09:00', end: '18:00', pause: 30 } };
    expect(decodeTemplate(encodeTemplate(s)).hours).toEqual({ week: 0, start: '', end: '', pause: 0 });
  });
});
