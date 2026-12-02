import { CHECK_KEYS, CHECK_LABELS, type Day, type DayMap, type Settings, liveDay } from './model';
import { dayProv, monthStats, tickets } from './calc';
import { fmtDayLong, fmtMonth, monthKeys, monthOf } from './dates';

const pctStr = (x: number | null) => (x === null ? '–' : `${Math.round(x * 100)} %`);
const eur = (n: number) => `${Math.round(n * 100) / 100} €`.replace('.', ',');

export function dayLine(k: string, d: Day | undefined, s: Settings): string {
  if (!d) return `${fmtDayLong(k)}: kein Eintrag`;
  if (d.frei) return `${fmtDayLong(k)}: frei${d.note ? ` · Notiz: ${d.note.replace(/\s+/g, ' ')}` : ''}`;
  const basics = CHECK_KEYS.map((c) => `${d.checks[c] ? '✓' : '✗'} ${CHECK_LABELS[c]}`).join(', ');
  const parts = [
    `NEU ${d.neu} · VVL ${d.vvl} · DSL ${d.dsl} · KV ${d.kv} · Handy ${d.handy} · Sonst. ${d.sonst} → ${tickets(d, s)} Tickets`,
    `VVL mit Zusatz ${d.vvlplus}`,
    `Anrufe ${d.anrufe}, Termine ${d.termine}`,
    `Provision ${eur(dayProv(d, s.rates))}${d.prov === null ? ' (geschätzt)' : ''}`,
    `Basics: ${basics}`,
    `Energie ${d.energy ? `${d.energy}/5` : '–'}`,
  ];
  if (d.note.trim()) parts.push(`Notiz: ${d.note.trim().replace(/\s+/g, ' ')}`);
  return `${fmtDayLong(k)}: ${parts.join(' · ')}`;
}

export function monthLine(ym: string, days: DayMap, s: Settings, today: string): string {
  const m = monthStats(ym, days, s, today);
  const g = s.goals;
  const provGoal = [g.provMin > 0 ? `Min ${g.provMin}` : '', g.provMax > 0 ? `Ziel ${g.provMax}` : ''].filter(Boolean).join(' / ');
  const parts = [
    `Provision ${eur(m.prov)}${provGoal ? ` (${provGoal})` : ''}${m.provForecast !== null ? `, Hochrechnung ≈ ${eur(Math.round(m.provForecast))}` : ''}`,
    ...(m.goals.length ? m.goals.map((r) => `${r.label} ${r.ist}/${r.ziel}${r.behind ? ' (hinter Soll)' : ''}`) : [`Tickets ${m.sums.tickets}`]),
    `VVL+ ${pctStr(m.vvlPlusQuote)}`,
    `Anrufe ${m.chain.anrufe} → Termine ${m.chain.termine} → KV ${m.chain.kv}`,
    `Basics ${m.basics.allFive}/${m.basics.counted} Tage, Doku ${m.basics.doku}/${m.basics.counted}`,
  ];
  return `Monat ${fmtMonth(ym)} (Soll ${Math.round(m.plan.fraction * 100)} %, ${m.plan.elapsed}/${m.plan.planned} Arbeitstage): ${parts.join(' · ')}`;
}

export const dayShareText = (k: string, days: DayMap, s: Settings, today: string) =>
  `${dayLine(k, liveDay(days[k]), s)}\n${monthLine(monthOf(k), days, s, today)}`;

export function monthShareText(ym: string, days: DayMap, s: Settings, today: string) {
  const lines = monthKeys(ym).filter((k) => liveDay(days[k])).map((k) => dayLine(k, liveDay(days[k]), s));
  return [`Shop-Tracker ${fmtMonth(ym)}`, ...lines, '', monthLine(ym, days, s, today)].join('\n');
}

/** Text für einen KI-Chat (z. B. Claude): Zahlen + Bitte um konkretes Coaching. Enthält keine Kundendaten. */
export function coachText(ym: string, days: DayMap, s: Settings, today: string) {
  return [
    'Du bist mein Verkaufscoach. Ich arbeite im B2C-Verkauf in einem Mobilfunk-Shop (vor allem Vertragsverlängerungen, dazu Neuverträge, DSL, Handys und Rückruf-Kunden).',
    'Analysiere meine Zahlen kurz: Wo liege ich hinter Soll, was ist mein größter Hebel (z. B. VVL mit Zusatz, Rückruf-Quote), und gib mir 3 konkrete Tipps für morgen.',
    '',
    monthShareText(ym, days, s, today),
  ].join('\n');
}
