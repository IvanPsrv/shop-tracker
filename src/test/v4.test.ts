import { describe, expect, it } from 'vitest';
import { ampelFor, ampelGoal, ampelProv, ampelToday, shiftProgress } from '../lib/status';
import { daySource, reportGroups, reportText, sumsSource, visibleGroups } from '../lib/report';
import { dailyTip, poolFor, tipsFor } from '../lib/tips';
import { sumDays } from '../lib/calc';
import type { Settings } from '../lib/model';
import { day, testSettings } from './fixtures';

const at = (h: number, m = 0) => new Date(2026, 11, 3, h, m);

describe('Ampel', () => {
  it('grün im Soll, gelb knapp dahinter, rot deutlich dahinter', () => {
    expect(ampelFor(5, 4, 20)).toBe('green');
    expect(ampelFor(20, 30, 20)).toBe('green'); // Ziel erreicht
    expect(ampelFor(3, 4, 20)).toBe('yellow'); // 1 Stück dahinter
    expect(ampelFor(2, 4, 20)).toBe('red');
    expect(ampelFor(17, 20, 100)).toBe('yellow'); // 15 % Toleranz
    expect(ampelFor(16, 20, 100)).toBe('red');
    expect(ampelGoal({ ist: 0, soll: 0.5, ziel: 10 })).toBe('yellow'); // Monatsanfang: nicht gleich rot
  });
  it('Provision: grün auf Ziel-Kurs, gelb auf Minimum-Kurs, rot darunter', () => {
    const s = { goals: { provMin: 1000, provMax: 1500 } };
    const plan = { fraction: 0.5 } as never;
    expect(ampelProv({ prov: 800, plan }, s)).toBe('green');
    expect(ampelProv({ prov: 600, plan }, s)).toBe('yellow');
    expect(ampelProv({ prov: 450, plan }, s)).toBe('red');
    expect(ampelProv({ prov: 1100, plan: { fraction: 0.9 } as never }, s)).toBe('yellow'); // Minimum erreicht, Ziel-Kurs nicht
    expect(ampelProv({ prov: 1500, plan: { fraction: 0.9 } as never }, s)).toBe('green');
    expect(ampelProv({ prov: 0, plan: { fraction: 0 } as never }, s)).toBe('green'); // erster Tag
    expect(ampelProv({ prov: 100, plan }, { goals: {} })).toBeNull();
  });
  it('Heute: nach Tageszeit mit großzügiger Toleranz', () => {
    expect(shiftProgress(at(9))).toBe(0);
    expect(shiftProgress(at(14, 30))).toBeCloseTo(0.5);
    expect(shiftProgress(at(21))).toBe(1);
    expect(shiftProgress(at(12), '08:00', '16:00')).toBeCloseTo(0.5);
    expect(ampelToday(0, 10, 0)).toBe('green'); // Schicht noch nicht begonnen
    expect(ampelToday(4, 10, 0.5)).toBe('yellow');
    expect(ampelToday(1, 10, 0.5)).toBe('red');
    expect(ampelToday(10, 10, 0.2)).toBe('green');
    expect(ampelToday(3, null, 0.5)).toBeNull();
  });
});

const tarSettings = (): Settings => {
  const s = testSettings();
  s.cats = s.cats.map((c) => (c.id === 'vvl' ? { ...c, tariffs: [{ id: 't_a', label: 'Tarif A' }, { id: 't_b', label: 'Tarif B' }] } : c));
  return s;
};

describe('Live-Report-Übertrag', () => {
  const s = tarSettings();
  const d = day({ neu: 1, dsl: 1, vvlplus: 2, anrufe: 4, termine: 1 });
  d.cnt.t_a = 3; d.cnt.t_b = 1; d.cnt.vvl = 1;

  it('gruppiert in Einstellungs-Reihenfolge mit Summe pro Kategorie', () => {
    const g = reportGroups(daySource(d, s), s);
    expect(g.map((x) => x.id)).toEqual(s.cats.map((c) => c.id));
    const vvl = g.find((x) => x.id === 'vvl')!;
    expect(vvl.total).toBe(5);
    expect(vvl.lines.map((l) => [l.label, l.n])).toEqual([['Tarif A', 3], ['Tarif B', 1], ['ohne Tarif', 1], ['davon mit Option', 2]]);
    expect(g.find((x) => x.id === 'neu')!.total).toBe(1);
  });
  it('blendet leere Gruppen und Zeilen aus, auf Wunsch alle', () => {
    const g = reportGroups(daySource(d, s), s);
    expect(visibleGroups(g, false).map((x) => x.id)).toEqual(['neu', 'vvl', 'dsl']);
    expect(visibleGroups(g, true)).toHaveLength(s.cats.length);
  });
  it('Monatssummen nutzen dieselbe Gruppierung', () => {
    const days = { '2026-12-01': d, '2026-12-02': d };
    const g = reportGroups(sumsSource(sumDays(['2026-12-01', '2026-12-02'], days, s)), s);
    expect(g.find((x) => x.id === 'vvl')!.lines.map((l) => l.n)).toEqual([6, 2, 2, 4]);
  });
  it('Text zum Kopieren', () => {
    const t = reportText('Live-Report Do 03.12.2026', reportGroups(daySource(d, s), s), { tickets: 7, prov: 61.4, provEstimated: true, anrufe: 4, termine: 1 });
    expect(t).toBe([
      'Live-Report Do 03.12.2026',
      'NEU: 1',
      'VVL: 5 (Tarif A 3 · Tarif B 1 · ohne Tarif 1) · davon mit Option 2',
      'DSL: 1',
      'Tickets: 7 · Provision ≈ 61 €',
      'Anrufe 4 · Termine 1',
    ].join('\n'));
  });
});

describe('Tages-Impuls', () => {
  it('ordnet Kategorien passenden Tipps zu', () => {
    expect(poolFor('dsl', 'DSL')).toBe('dsl');
    expect(poolFor('kv', 'KV (Rückruf)')).toBe('kv');
    expect(poolFor('c_x', 'Handy mit Vers.')).toBe('vers');
    expect(poolFor('c_y', 'Handy ohne Vers.')).toBe('handy');
    expect(poolFor('c_z', 'Vor-VVL Wiedervorl.')).toBe('vvl');
    expect(poolFor('c_q', 'Zubehör')).toBe('general');
  });
  it('passende Tipps zuerst, täglich anders, Weitertippen wechselt', () => {
    const c = { date: '2026-12-03', bottleneck: { id: 'dsl', label: 'DSL' }, optionBehind: true };
    const list = tipsFor(c);
    expect(list[0]).toMatch(/DSL|Internet/);
    expect(new Set(list).size).toBe(list.length);
    expect(dailyTip(c, 0)).toBe(list[0]);
    expect(dailyTip(c, 1)).toBe(list[1]);
    expect(dailyTip(c, list.length)).toBe(list[0]);
    expect(dailyTip({ date: '2026-12-04' })).not.toBe(dailyTip({ date: '2026-12-03' }));
  });
});
