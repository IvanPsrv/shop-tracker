import { type DayMap, type Settings, catCount, dayHours, liveDay } from './model';
import { dayProv, tickets } from './calc';

/** Zeile fürs Google Sheet (Upsert per Datum). Spalten = Kategorie-/Basic-ids, neue werden im Sheet ergänzt. */
export function syncRow(k: string, days: DayMap, s: Settings) {
  const r = days[k];
  const d = liveDay(r);
  if (!d) return { datum: k, geloescht: true, ts: r?.ts ?? Date.now() };
  return {
    datum: k, ts: d.ts, frei: d.frei,
    ...Object.fromEntries(s.cats.flatMap((c) => [[c.id, catCount(d, c)], ...(c.tariffs ?? []).map((t) => [t.id, d.cnt[t.id] ?? 0])])),
    tickets: tickets(d, s), vvlplus: d.vvlplus, anrufe: d.anrufe, termine: d.termine,
    prov_report: d.prov, provision: dayProv(d, s),
    ...Object.fromEntries(s.basics.map((b) => [b.id, !!d.checks[b.id]])),
    start: d.start, ende: d.end, pause: d.pause, stunden: Math.round(dayHours(d) * 100) / 100,
    energie: d.energy, notiz: d.note,
  };
}

/**
 * Sendet Zeilen an den Apps-Script-Webhook. Content-Type text/plain + no-cors vermeidet den CORS-Preflight;
 * die Antwort ist dadurch nicht lesbar – ein Netzwerkfehler wirft, ansonsten gilt es als gesendet.
 */
export async function pushRows(url: string, rows: unknown[]) {
  if (!rows.length) return;
  await fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ rows }) });
}
