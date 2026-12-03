import { type Day, type Settings, VVL_ID, catCount, count, findCat } from './model';
import type { Sums } from './calc';

/**
 * Live-Report-Übertrag: Zahlen genau so gruppiert wie Kategorien und Tarife in den Einstellungen
 * (= Reihenfolge des Live-Reports) – mit Summe pro Kategorie, damit am Feierabend nichts nachgerechnet werden muss.
 */
export interface ReportLine { id: string; label: string; n: number; note?: boolean }
export interface ReportGroup { id: string; label: string; total: number; ticket: boolean; lines: ReportLine[] }

/** Woher die Zahlen kommen: ein Tag oder die Monatssummen */
export interface ReportSource { cat: (id: string) => number; tar: (id: string) => number; vvlplus: number }

export const daySource = (d: Day, s: Pick<Settings, 'cats'>): ReportSource => ({
  cat: (id) => { const c = findCat(s, id); return c ? catCount(d, c) : 0; },
  tar: (id) => count(d, id),
  vvlplus: d.vvlplus,
});
export const sumsSource = (x: Sums): ReportSource => ({ cat: (id) => x.cnt[id] ?? 0, tar: (id) => x.tar[id] ?? 0, vvlplus: x.vvlplus });

export function reportGroups(src: ReportSource, s: Pick<Settings, 'cats'>): ReportGroup[] {
  return s.cats.map((c) => {
    const total = src.cat(c.id);
    const lines: ReportLine[] = [];
    if (c.tariffs?.length) {
      let tarSum = 0;
      for (const t of c.tariffs) { const n = src.tar(t.id); tarSum += n; lines.push({ id: t.id, label: t.label, n }); }
      if (total - tarSum > 0) lines.push({ id: `${c.id}:ohne`, label: 'ohne Tarif', n: total - tarSum });
    }
    if (c.id === VVL_ID) lines.push({ id: 'vvlplus', label: 'davon mit Option', n: src.vvlplus, note: true });
    return { id: c.id, label: c.label, total, ticket: c.ticket, lines };
  });
}

/** Nur Gruppen/Zeilen mit Zahlen (Hinweiszeilen wie „davon mit Option“ nur, wenn die Gruppe etwas enthält) */
export function visibleGroups(groups: ReportGroup[], all: boolean): ReportGroup[] {
  if (all) return groups;
  return groups.filter((g) => g.total > 0).map((g) => ({ ...g, lines: g.lines.filter((l) => l.n > 0) }));
}

export interface ReportTotals { tickets: number; prov: number; provEstimated: boolean; anrufe: number; termine: number }

const eur = (n: number) => `${Math.round(n)} €`;

/** Als Text zum Kopieren – eine Zeile pro Kategorie */
export function reportText(title: string, groups: ReportGroup[], t: ReportTotals): string {
  const lines = visibleGroups(groups, false).map((g) => {
    const tar = g.lines.filter((l) => !l.note).map((l) => `${l.label} ${l.n}`);
    const notes = g.lines.filter((l) => l.note).map((l) => ` · ${l.label} ${l.n}`);
    return `${g.label}: ${g.total}${tar.length ? ` (${tar.join(' · ')})` : ''}${notes.join('')}`;
  });
  return [
    title,
    ...(lines.length ? lines : ['Noch keine Abschlüsse']),
    `Tickets: ${t.tickets} · Provision ${t.provEstimated ? '≈ ' : ''}${eur(t.prov)}`,
    ...(t.anrufe || t.termine ? [`Anrufe ${t.anrufe} · Termine ${t.termine}`] : []),
  ].join('\n');
}
