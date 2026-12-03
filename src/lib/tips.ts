/**
 * Tages-Impuls: ein kurzer Verkaufs-Tipp, passend zu deinem aktuellen Engpass.
 * Wird auf dem Gerät aus deinen Zahlen gewählt (kein Server, keine KI im Hintergrund) und wechselt täglich;
 * Antippen zeigt den nächsten.
 */
type Pool = 'dsl' | 'kv' | 'neu' | 'vers' | 'handy' | 'vvl' | 'option' | 'general';

const TIPS: Record<Pool, string[]> = {
  dsl: [
    'VVL-Kunden fragen: „Wie zufrieden sind Sie mit Ihrem Internet zu Hause?“',
    'DSL-Verfügbarkeit direkt im Gespräch prüfen – eine konkrete Adresse schafft den Abschluss.',
    'Wer Mobilfunk verlängert, entscheidet oft auch übers Internet zu Hause.',
  ],
  kv: [
    'Rückrufe vormittags erledigen – da erreichst du die meisten Kunden.',
    'Beim Rückruf einen festen Termin mit Uhrzeit vereinbaren – nicht „mal vorbeikommen“.',
    'Ruhige Minute? Zwei Rückrufe einschieben – das füllt deine Termine.',
  ],
  neu: [
    'Nach dem Haushalt fragen: Partner, Kinder oder Tablet brauchen oft eine eigene Karte.',
    'Wechselwilligen die Rufnummernmitnahme aktiv anbieten – das nimmt die größte Hürde.',
  ],
  vers: [
    'Versicherung bei jedem Gerät ansprechen – mit Beispiel: Displaybruch oder Diebstahl.',
    'Monatsbetrag der Versicherung neben den Reparaturpreis stellen – das überzeugt.',
  ],
  handy: [
    'Nach dem Alter des Handys fragen – nach zwei, drei Jahren lohnt sich ein neues spürbar.',
  ],
  vvl: [
    'Bei jedem Kunden prüfen, ob schon verlängert werden kann – viele wissen es nicht.',
  ],
  option: [
    'Option gleich mit dem Tarif nennen – als Teil des Angebots, nicht als Extra-Frage.',
    'Faustregel für ⅓: Nach zwei VVL ohne Option ist die nächste deine Options-VVL.',
  ],
  general: [
    'Jeden Abschluss direkt nach dem Gespräch eintragen – spart abends das Suchen.',
    'Vorsprung in den ersten zwei Wochen schützt vor einem schwachen Monatsende.',
    'Am Gesprächsende zusammenfassen, was der Kunde bekommt – Klarheit bringt den Abschluss.',
    'Was hat heute funktioniert? Beim nächsten Kunden genauso machen.',
    'Erst zuhören, wie der Kunde sein Handy nutzt – dann passt das Angebot auf Anhieb.',
    'Kurze Flaute? Für Rückrufe nutzen – das füllt die Termine für morgen.',
  ],
};

/** Welcher Tipp-Bereich passt zu einer Kategorie? */
export function poolFor(id: string, label: string): Pool {
  const l = label.toLowerCase();
  if (id === 'dsl' || /dsl|internet|festnetz|kabel/.test(l)) return 'dsl';
  if (id === 'kv' || /\bkv\b|rückruf/.test(l)) return 'kv';
  if (/mit\s*vers|versich/.test(l)) return 'vers';
  if (id === 'neu' || /\bneu/.test(l)) return 'neu';
  if (id === 'vvl' || /vvl|verläng/.test(l)) return 'vvl';
  if (id === 'handy' || /handy|gerät|smartphone|hardware/.test(l)) return 'handy';
  return 'general';
}

const dayNo = (k: string) => Math.floor(Date.UTC(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8, 10))) / 864e5);
const rotate = <T,>(a: T[], n: number) => (a.length ? [...a.slice(n % a.length), ...a.slice(0, n % a.length)] : a);

export interface TipCtx {
  /** Tag (YYYY-MM-DD) – der Tipp wechselt täglich */
  date: string;
  /** Engpass-Kategorie des Monats (falls vorhanden) */
  bottleneck?: { id: string; label: string } | null;
  /** Options-Quote bei VVL unter Ziel? */
  optionBehind?: boolean;
}

/** Reihenfolge der Tipps für heute: passende zuerst, dann allgemeine. `offset` = wie oft weitergetippt wurde. */
export function tipsFor(c: TipCtx): string[] {
  const n = dayNo(c.date);
  const own: string[] = [];
  const pool = c.bottleneck ? poolFor(c.bottleneck.id, c.bottleneck.label) : null;
  if (pool && pool !== 'general') own.push(...rotate(TIPS[pool], n));
  if (c.optionBehind) own.push(...rotate(TIPS.option, n));
  return [...new Set([...own, ...rotate(TIPS.general, n)])];
}

export const dailyTip = (c: TipCtx, offset = 0) => { const t = tipsFor(c); return t[((offset % t.length) + t.length) % t.length]; };
