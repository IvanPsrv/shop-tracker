import { describe, expect, it } from 'vitest';
import { buildExport, isLegacyDay, isLegacySettings, mergeCfgs, mergeDays, parseImport, sanitizeDay, sanitizeSettings } from '../lib/importExport';
import { DEFAULT_BASICS, DEFAULT_CATS, type Day, defaultSettings, emptyDay } from '../lib/model';
import { dayShareText } from '../lib/share';
import { testSettings } from './fixtures';

const sample = {
  app: 'shop-tracker', version: 1, exported: '2026-12-02T20:00:00.000Z',
  settings: { goals: { tickets: 150, neu: 15, vvl: 80, dsl: 8, kv: 20, provMin: 800, provMax: 1200 },
    rates: { neu: 12, vvl: 2, dsl: 8, kv: 4, handy: 6, sonst: 1 }, kvTicket: true, sat: true, free: 1 },
  months: { '2026-12': { days: { '2026-12-02': { ts: 0, neu: 0, vvl: 0, dsl: 0, kv: 0, handy: 0, sonst: 0,
    anrufe: 0, termine: 0, vvlplus: 0, prov: null,
    checks: { doku: false, zeit: false, kleid: false, rein: false, handyfrei: false },
    energy: 0, note: '', frei: false } } } },
};

const v1day = { ts: 7, neu: 1, vvl: 5, dsl: 0, kv: 2, handy: 1, sonst: 0, anrufe: 10, termine: 3, vvlplus: 2, prov: 37,
  checks: { doku: true, zeit: true, kleid: false, rein: true, handyfrei: true }, energy: 4, note: 'gut', frei: false };

describe('Import', () => {
  it('liest das ursprüngliche Format (v1) und wandelt es um', () => {
    const r = parseImport(JSON.stringify(sample));
    const { kvTicket: _k, ...rest } = sample.settings;
    expect(r.settings).toEqual({ ...rest, cats: DEFAULT_CATS, basics: DEFAULT_BASICS, state: 'NI', periodStart: 1, vvlPlus: 0, bonus: 0, pushMode: 'above', hours: { week: 0, start: '', end: '', pause: 0 } });
    expect(r.days['2026-12-02']).toEqual(emptyDay());
    expect(r.cfgs).toEqual({});
    expect(r.skipped).toEqual([]);
  });
  it('v1-Tag: Zahlen landen in cnt, Basics bleiben erhalten, Zeitstempel unverändert', () => {
    const d = sanitizeDay(v1day) as Day;
    expect(d).toEqual({ ts: 7, cnt: { neu: 1, vvl: 5, kv: 2, handy: 1 }, anrufe: 10, termine: 3, vvlplus: 2, prov: 37,
      checks: { doku: true, zeit: true, rein: true, handyfrei: true }, energy: 4, note: 'gut', frei: false, start: '', end: '', pause: 0 });
    expect(isLegacyDay(v1day)).toBe(true);
    expect(isLegacyDay(d)).toBe(false);
    expect(isLegacyDay({ del: true, ts: 1 })).toBe(false);
  });
  it('v1-Einstellungen: „KV zählt nicht als Ticket“ wird übernommen', () => {
    const st = sanitizeSettings({ ...sample.settings, kvTicket: false });
    expect(st.cats.find((c) => c.id === 'kv')!.ticket).toBe(false);
    expect(st.cats.filter((c) => c.ticket)).toHaveLength(5);
    expect(isLegacySettings(sample.settings)).toBe(true);
    expect(isLegacySettings(st)).toBe(false);
  });
  it('Kategorien/Basics werden geprüft: ungültige ids, Doppelte und reservierte Namen fallen weg', () => {
    const st = sanitizeSettings({
      cats: [{ id: 'c_a', label: '  Zubehör  ' }, { id: 'c_a', label: 'doppelt' }, { id: 'tickets', label: 'x' }, { id: 'A B', label: 'x' }, { id: 'c_b', label: '', ticket: false }],
      basics: [{ id: 'c_a', label: 'kollidiert' }, { id: 'b_x', label: 'Kasse' }],
      state: 'XX', periodStart: 40,
    });
    expect(st.cats).toEqual([{ id: 'c_a', label: 'Zubehör', ticket: true }, { id: 'c_b', label: 'c_b', ticket: false }]);
    expect(st.basics).toEqual([{ id: 'b_x', label: 'Kasse' }]);
    expect(st.state).toBe('NI');
    expect(st.periodStart).toBe(28);
    expect(sanitizeSettings({ cats: [], basics: [] }).cats).toEqual(DEFAULT_CATS);
    expect(sanitizeSettings({ basics: [] }).basics).toEqual([]);
  });
  it('Export → Import ist verlustfrei (Roundtrip inkl. Monatszielen und Löschmarkern)', () => {
    const r = parseImport(JSON.stringify(sample));
    const cfgs = { '2026-11': { goals: { ...r.settings!.goals, tickets: 99 }, rates: r.settings!.rates } };
    const out = buildExport(r.settings!, { ...r.days, '2026-12-03': { del: true, ts: 9 } }, cfgs, new Date('2026-12-02T20:00:00Z'));
    expect(Object.keys(out)).toEqual(['app', 'version', 'exported', 'settings', 'months']);
    expect(Object.keys(out.months)).toEqual(['2026-11', '2026-12']);
    expect(out.version).toBe(2);
    expect(out.months['2026-12'].days['2026-12-02']).toEqual(emptyDay());
    const back = parseImport(JSON.stringify(out));
    expect(back.days['2026-12-03']).toEqual({ del: true, ts: 9 });
    expect(back.cfgs).toEqual(cfgs);
    expect(back.settings).toEqual(r.settings);
  });
  it('validiert: negative/kaputte Zahlen → 0, unbekannte Felder weg, falsche Daten übersprungen', () => {
    const bad = structuredClone(sample) as any;
    bad.settings.goals.tickets = -5;
    bad.settings.extra = 1;
    bad.months['2026-12'].days['2026-12-02'] = { ts: 3, neu: -1, vvl: '4', dsl: 'x', kv: 2.6, prov: -3, energy: 9, note: 'a'.repeat(2000), checks: { doku: true, foo: true }, kundenname: 'Max' };
    bad.months['2026-12'].days['2026-13-01'] = { ts: 1 };
    bad.months['2026-12'].days['2026-11-30'] = { ts: 1 };
    bad.months['banane'] = { days: {} };
    const r = parseImport(bad);
    const d = r.days['2026-12-02'] as Day;
    expect(r.settings!.goals.tickets).toBe(0);
    expect(r.settings).not.toHaveProperty('extra');
    expect(d).toMatchObject({ cnt: { vvl: 4, kv: 3 }, prov: null, energy: 5 });
    expect(d.note.length).toBe(1000);
    expect(d.checks).toEqual({ doku: true, foo: true });
    expect(d).not.toHaveProperty('kundenname');
    expect(r.skipped.sort()).toEqual(['2026-11-30', '2026-13-01', 'banane']);
  });
  it('lehnt fremde Dateien ab', () => {
    expect(() => parseImport('{"app":"x","months":{}}')).toThrow();
    expect(() => parseImport('nope')).toThrow('Kein gültiges JSON.');
  });
});

describe('Merge', () => {
  const a: Day = { ...emptyDay(), ts: 100, cnt: { vvl: 3 } };
  const b: Day = { ...emptyDay(), ts: 200, cnt: { vvl: 7 } };
  it('neuerer ts gewinnt in beide Richtungen', () => {
    expect(mergeDays({ x: a }, { x: b }).merged.x).toBe(b);
    expect(mergeDays({ x: b }, { x: a }).merged.x).toBe(b);
    expect(mergeDays({ x: b }, { x: a }).changed).toEqual([]);
  });
  it('Gleichstand behält lokal', () => expect(mergeDays({ x: a }, { x: { ...a, cnt: { vvl: 99 } } }).merged.x).toBe(a));
  it('gelöschte Tage tauchen nicht wieder auf', () => {
    const del = { del: true as const, ts: 300 };
    expect(mergeDays({ x: del }, { x: b }).merged.x).toBe(del);
    expect(mergeDays({ x: b }, { x: del }).merged.x).toBe(del);
    expect(mergeDays({}, { x: del }).merged.x).toBe(del);
  });
  it('Monatsziele: ergänzen oder überschreiben', () => {
    const s = testSettings();
    const mine = { '2026-12': { goals: s.goals, rates: s.rates } };
    const theirs = { '2026-12': { goals: { ...s.goals, kv: 1 }, rates: s.rates }, '2026-11': { goals: s.goals, rates: s.rates } };
    expect(mergeCfgs(mine, theirs, false)['2026-12'].goals.kv).toBe(20);
    expect(Object.keys(mergeCfgs(mine, theirs, false)).sort()).toEqual(['2026-11', '2026-12']);
    expect(mergeCfgs(mine, theirs, true)['2026-12'].goals.kv).toBe(1);
  });
});

describe('Chat-Text', () => {
  it('Tagesstand im gewünschten Format', () => {
    const d = sanitizeDay(v1day) as Day;
    const t = dayShareText('2026-12-02', { '2026-12-02': d }, defaultSettings(), '2026-12-02');
    expect(t.split('\n')[0]).toBe('Mi 02.12.2026: NEU 1 · VVL 5 · DSL 0 · KV 2 · Handy 1 · Sonstige 0 → 9 Tickets · VVL mit Option 2 · Anrufe 10, Termine 3 · Provision 37 € · Basics: ✓ Doku, ✓ Pünktlich, ✗ Kleidung/Schild, ✓ Reinigung, ✓ Kein Privathandy · Energie 4/5 · Notiz: gut');
    expect(t.split('\n')[1]).toMatch(/^Monat Dezember 2026/);
    const withGoals = dayShareText('2026-12-02', { '2026-12-02': d }, testSettings(), '2026-12-02').split('\n')[1];
    expect(withGoals).toContain('Provision 37 € (Min 800 / Ziel 1200)');
    expect(withGoals).toContain('NEU 1/15');
  });
});

describe('Chat-Text mit eigenen Kategorien und Zeitraum', () => {
  it('nutzt Namen der Kategorien und zeigt den Zeitraum', () => {
    const st = { ...defaultSettings(), periodStart: 26, cats: [{ id: 'c_tv', label: 'TV', ticket: true }], basics: [] };
    const d: Day = { ...emptyDay(), ts: 1, cnt: { c_tv: 3 } };
    const t = dayShareText('2026-11-30', { '2026-11-30': d }, st, '2026-11-30').split('\n');
    expect(t[0]).toBe('Mo 30.11.2026: TV 3 → 3 Tickets · Anrufe 0, Termine 0 · Provision 0 € (geschätzt) · Energie –');
    expect(t[1]).toMatch(/^Monat Dezember 2026 \(26\.11\.–25\.12\.\)/);
  });
});

describe('Tarife prüfen', () => {
  it('doppelte ids zwischen Kategorien und Tarifen fallen weg, PUSH-Sätze bleiben', () => {
    const st = sanitizeSettings({
      cats: [{ id: 'neu', label: 'NEU', tariffs: [{ id: 't_a', label: 'A' }, { id: 't_a', label: 'doppelt' }, { id: 'neu', label: 'x' }] }, { id: 't_a', label: 'Kollision' }],
      rates: { neu: 12, 'push.neu': 25, 'push.X': 5, 'foo.neu': 1 },
      pushMode: 'all',
    });
    expect(st.cats).toEqual([{ id: 'neu', label: 'NEU', ticket: true, tariffs: [{ id: 't_a', label: 'A' }] }]);
    expect(st.rates).toEqual({ neu: 12, 'push.neu': 25 });
    expect(st.pushMode).toBe('all');
    expect(sanitizeSettings({}).pushMode).toBe('above');
  });
});

describe('Arbeitszeit', () => {
  it('Uhrzeiten werden geprüft, Pause begrenzt', () => {
    const d = sanitizeDay({ ts: 1, start: '09:00', end: '25:00', pause: 9999 }) as Day;
    expect(d.start).toBe('09:00');
    expect(d.end).toBe('');
    expect(d.pause).toBe(600);
  });
  it('Vorlage überträgt keine persönlichen Arbeitszeiten', () => {
    const st = sanitizeSettings({ hours: { week: 40, start: '09:00', end: '18:00', pause: 60 } });
    expect(st.hours).toEqual({ week: 40, start: '09:00', end: '18:00', pause: 60 });
  });
});
