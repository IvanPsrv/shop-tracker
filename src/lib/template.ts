import type { Settings } from './model';
import { sanitizeSettings } from './importExport';

/**
 * Team-Vorlage: Kategorien, Basics, Ziele, Provisionssätze und Regeln als kurzer Text-Code,
 * der z. B. per WhatsApp geteilt und in der App eingefügt wird. Enthält keine Verkaufsdaten.
 * Ältere Codes ohne Kategorien ergeben die bisherigen Standard-Kategorien.
 */
export const TEMPLATE_PREFIX = 'ST1.';

// UTF-8-sicher (Umlaute in Kategorienamen)
const toB64Url = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64Url = (s: string) => {
  const t = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(t + '='.repeat((4 - (t.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)));
};

export function encodeTemplate(s: Settings): string {
  const payload = {
    c: s.cats.map((c) => (c.tariffs?.length ? [c.id, c.label, c.ticket ? 1 : 0, c.tariffs.map((t) => [t.id, t.label])] : [c.id, c.label, c.ticket ? 1 : 0])),
    bs: s.basics.map((b) => [b.id, b.label]),
    st: s.state, ps: s.periodStart,
    g: s.goals, r: s.rates, s: s.sat, f: s.free, v: s.vvlPlus, b: s.bonus, ...(s.pushMode === 'all' ? { pm: 'all' } : {}),
  };
  return TEMPLATE_PREFIX + toB64Url(JSON.stringify(payload));
}

/** Findet den Code auch mitten in einer weitergeleiteten Nachricht. */
export function decodeTemplate(text: string): Settings {
  const m = /ST1\.([A-Za-z0-9_-]{8,})/.exec(text);
  if (!m) throw new Error('Kein Vorlagen-Code gefunden (er beginnt mit „ST1.“).');
  let raw: unknown;
  try { raw = JSON.parse(fromB64Url(m[1])); } catch { throw new Error('Der Vorlagen-Code ist unvollständig oder beschädigt.'); }
  if (typeof raw !== 'object' || raw === null) throw new Error('Der Vorlagen-Code ist unvollständig oder beschädigt.');
  const r = raw as Record<string, unknown>;
  const rows = (x: unknown) => (Array.isArray(x) ? x.filter(Array.isArray) as unknown[][] : undefined);
  return sanitizeSettings({
    cats: rows(r.c)?.map(([id, label, t, tar]) => ({ id, label, ticket: t !== 0, tariffs: rows(tar)?.map(([tid, tl]) => ({ id: tid, label: tl })) })),
    basics: rows(r.bs)?.map(([id, label]) => ({ id, label })),
    kvTicket: r.k, state: r.st, periodStart: r.ps,
    goals: r.g, rates: r.r, sat: r.s, free: r.f, vvlPlus: r.v, bonus: r.b, pushMode: r.pm,
  });
}

export function templateMessage(code: string, url: string): string {
  return [
    'Shop-Tracker – Team-Vorlage',
    `1. Auf dem iPhone in Safari öffnen: ${url}`,
    '2. Teilen → „Zum Home-Bildschirm“ → Hinzufügen',
    '3. App über das neue Symbol öffnen → „Vorlage einfügen“ → diese Nachricht kopieren und einfügen',
    '4. Ziele mit deiner eigenen Zielvereinbarung abgleichen',
    'Deine Zahlen bleiben nur auf deinem Handy.',
    '',
    code,
  ].join('\n');
}
