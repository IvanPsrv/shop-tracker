import type { Settings } from './model';
import { sanitizeSettings } from './importExport';

/**
 * Team-Vorlage: Ziele, Provisionssätze und Arbeitstage-Regeln als kurzer Text-Code,
 * der z. B. per WhatsApp geteilt und in der App eingefügt wird. Enthält keine Verkaufsdaten.
 */
export const TEMPLATE_PREFIX = 'ST1.';

const toB64Url = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64Url = (s: string) => {
  const t = s.replace(/-/g, '+').replace(/_/g, '/');
  return atob(t + '='.repeat((4 - (t.length % 4)) % 4));
};

export function encodeTemplate(s: Settings): string {
  const payload = { g: s.goals, r: s.rates, k: s.kvTicket, s: s.sat, f: s.free, v: s.vvlPlus, b: s.bonus };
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
  return sanitizeSettings({ goals: r.g, rates: r.r, kvTicket: r.k, sat: r.s, free: r.f, vvlPlus: r.v, bonus: r.b });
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
