import { type Day, type DayMap, type Settings, VVL_ID, catCount, dayHours, goal, hasCat, liveDay } from './model';
import { dayProv, monthStats, tickets } from './calc';
import { fmtDayLong, fmtMonth, fmtRange, periodKeys, periodOf } from './dates';

const pctStr = (x: number | null) => (x === null ? '–' : `${Math.round(x * 100)} %`);
const eur = (n: number) => `${Math.round(n * 100) / 100} €`.replace('.', ',');
const h1 = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');

export function dayLine(k: string, d: Day | undefined, s: Settings): string {
  if (!d) return `${fmtDayLong(k)}: kein Eintrag`;
  if (d.frei) return `${fmtDayLong(k)}: frei${d.note ? ` · Notiz: ${d.note.replace(/\s+/g, ' ')}` : ''}`;
  const cats = s.cats.map((c) => {
    const parts = (c.tariffs ?? []).filter((t) => d.cnt[t.id]).map((t) => `${t.label} ${d.cnt[t.id]}`);
    return `${c.label} ${catCount(d, c)}${parts.length ? ` (${parts.join(', ')})` : ''}`;
  }).join(' · ');
  const parts = [`${cats} → ${tickets(d, s)} Tickets`];
  if (hasCat(s, VVL_ID)) parts.push(`VVL mit Zusatz ${d.vvlplus}`);
  parts.push(`Anrufe ${d.anrufe}, Termine ${d.termine}`);
  parts.push(`Provision ${eur(dayProv(d, s))}${d.prov === null ? ' (geschätzt)' : ''}`);
  if (s.basics.length) parts.push(`Basics: ${s.basics.map((b) => `${d.checks[b.id] ? '✓' : '✗'} ${b.label}`).join(', ')}`);
  const hrs = dayHours(d);
  if (hrs > 0) parts.push(`Arbeitszeit ${d.start}–${d.end}${d.pause ? ` (${d.pause} min Pause)` : ''} = ${h1(hrs)} h, ${eur(dayProv(d, s) / hrs)}/h`);
  parts.push(`Energie ${d.energy ? `${d.energy}/5` : '–'}`);
  if (d.note.trim()) parts.push(`Notiz: ${d.note.trim().replace(/\s+/g, ' ')}`);
  return `${fmtDayLong(k)}: ${parts.join(' · ')}`;
}

const periodTitle = (ym: string, s: Settings) => { const r = fmtRange(ym, s.periodStart); return `${fmtMonth(ym)}${r ? ` (${r})` : ''}`; };

export function monthLine(ym: string, days: DayMap, s: Settings, today: string): string {
  const m = monthStats(ym, days, s, today);
  const min = goal(s.goals, 'provMin'), max = goal(s.goals, 'provMax');
  const provGoal = [min > 0 ? `Min ${min}` : '', max > 0 ? `Ziel ${max}` : ''].filter(Boolean).join(' / ');
  const parts = [
    `Provision ${eur(m.prov)}${provGoal ? ` (${provGoal})` : ''}${m.provForecast !== null ? `, Hochrechnung ≈ ${eur(Math.round(m.provForecast))}` : ''}`,
    ...(m.goals.length ? m.goals.map((r) => `${r.label} ${r.ist}/${r.ziel}${r.behind ? ' (hinter Soll)' : ''}`) : [`Tickets ${m.sums.tickets}`]),
  ];
  if (m.push) parts.push(m.push.unlocked ? `PUSH freigeschaltet (+${eur(m.push.bonus)})` : `PUSH noch nicht frei (fehlt: ${m.push.gates.filter((g) => !g.done).map((g) => `${g.ziel - g.ist} ${g.label}`).join(', ')})`);
  if (hasCat(s, VVL_ID)) parts.push(`VVL+ ${pctStr(m.vvlPlusQuote)}`);
  parts.push(`Anrufe ${m.chain.anrufe} → Termine ${m.chain.termine}${s.cats.some((c) => c.id === 'kv') ? ` → KV ${m.chain.kv}` : ''}`);
  if (s.basics.length) parts.push(`Basics ${m.basics.allDone}/${m.basics.counted} Tage komplett`);
  if (m.hours.total > 0) parts.push(`Stunden ${h1(m.hours.total)} an ${m.hours.days} Tagen, ${eur(m.hours.provPerHour ?? 0)}/h${m.hours.saldo !== null ? `, Stundenkonto ${m.hours.saldo >= 0 ? '+' : ''}${h1(m.hours.saldo)} h` : ''}`);
  return `Monat ${periodTitle(ym, s)} (Soll ${Math.round(m.plan.fraction * 100)} %, ${m.plan.elapsed}/${m.plan.planned} Arbeitstage): ${parts.join(' · ')}`;
}

export const dayShareText = (k: string, days: DayMap, s: Settings, today: string) =>
  `${dayLine(k, liveDay(days[k]), s)}\n${monthLine(periodOf(k, s.periodStart), days, s, today)}`;

export function monthShareText(ym: string, days: DayMap, s: Settings, today: string) {
  const lines = periodKeys(ym, s.periodStart).filter((k) => liveDay(days[k])).map((k) => dayLine(k, liveDay(days[k]), s));
  return [`Shop-Tracker ${periodTitle(ym, s)}`, ...lines, '', monthLine(ym, days, s, today)].join('\n');
}

/** Text für einen KI-Chat (z. B. Claude): Zahlen + Bitte um konkretes Coaching. Enthält keine Kundendaten. */
export function coachText(ym: string, days: DayMap, s: Settings, today: string) {
  return [
    `Du bist mein Verkaufscoach. Ich arbeite im Verkauf in einem Shop. Meine Abschluss-Kategorien: ${s.cats.map((c) => c.label).join(', ')}.`,
    'Analysiere meine Zahlen kurz: Wo liege ich hinter Soll, was ist mein größter Hebel, und gib mir 3 konkrete Tipps für morgen.',
    '',
    monthShareText(ym, days, s, today),
  ].join('\n');
}
