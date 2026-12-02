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
    expect(s.kvTicket).toBe(true);
    expect(s.sat).toBe(false);
    expect(s.free).toBe(6);
    expect(s.vvlPlus).toBe(100);
    expect(s.bonus).toBe(0);
  });
});
