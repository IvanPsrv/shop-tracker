import type { DayMap, DayRecord } from './model';

/**
 * Notfall-Zwischenspeicher: Klappt das Schreiben in IndexedDB nicht, landet der Tag zusätzlich hier (localStorage).
 * Beim nächsten Start bzw. beim Zurückkehren in die App wird er nachgetragen. So geht kein Tipp verloren.
 */
const KEY = 'shop-tracker-pending';

export function readJournal(): DayMap {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as DayMap) : {};
  } catch { return {}; }
}

export function addToJournal(k: string, rec: DayRecord): boolean {
  try {
    const j = readJournal();
    j[k] = rec;
    localStorage.setItem(KEY, JSON.stringify(j));
    return true;
  } catch { return false; }
}

/** Einträge entfernen, die inzwischen sicher gespeichert sind (nur wenn nicht neuer geworden) */
export function dropFromJournal(saved: DayMap) {
  try {
    if (!localStorage.getItem(KEY)) return;
    const j = readJournal();
    for (const [k, r] of Object.entries(saved)) if (j[k] && j[k].ts <= r.ts) delete j[k];
    if (Object.keys(j).length) localStorage.setItem(KEY, JSON.stringify(j));
    else localStorage.removeItem(KEY);
  } catch { /* egal */ }
}
