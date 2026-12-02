import { CHECK_KEYS, type DayMap, type Settings, liveDay } from './model';
import { dayProv, tickets } from './calc';

/** Zeile fürs Google Sheet (Upsert per Datum). */
export function syncRow(k: string, days: DayMap, s: Settings) {
  const r = days[k];
  const d = liveDay(r);
  if (!d) return { datum: k, geloescht: true, ts: r?.ts ?? Date.now() };
  return {
    datum: k, ts: d.ts, frei: d.frei,
    neu: d.neu, vvl: d.vvl, dsl: d.dsl, kv: d.kv, handy: d.handy, sonst: d.sonst,
    tickets: tickets(d, s), vvlplus: d.vvlplus, anrufe: d.anrufe, termine: d.termine,
    prov_report: d.prov, provision: dayProv(d, s.rates),
    ...Object.fromEntries(CHECK_KEYS.map((c) => [c, d.checks[c]])),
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
