import { type DayMap, type Settings, VVL_ID, liveDay } from './model';
import { holidayName, isWorkday } from './dates';
import { type MonthStats, bottleneck, dayTargets, monthStats } from './calc';
import { actualFor } from './gamify';

export type Tone = 'good' | 'go' | 'calm' | 'warn';
export interface FocusItem { key: string; label: string; have: number; need: number; euro?: boolean }
export interface CoachMsg {
  title: string;
  text: string;
  tone: Tone;
  /** offene Tagesziele, wichtigstes zuerst */
  focus: FocusItem[];
  /** Ticket-Fortschritt heute (für den Ring) */
  ticketsHave: number;
  ticketsNeed: number | null;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const greet = (h: number) => (h < 11 ? 'Guten Morgen' : h < 17 ? 'Hallo' : 'Guten Abend');

/** Ein Satz zum PUSH-Stand, wenn er gerade relevant ist */
function pushLine(m: MonthStats): string {
  const p = m.push;
  if (!p || !p.gates.length) return '';
  if (p.unlocked) {
    const best = [...p.rows].sort((a, b) => b.push - a.push)[0];
    return best ? `PUSH läuft: Jeder ${best.label} bringt jetzt ${best.push} €.` : '';
  }
  const open = p.gates.filter((g) => !g.done);
  if (open.length > 3) return '';
  return `Bis PUSH fehlen noch: ${open.map((g) => `${g.ziel - g.ist} ${g.label}`).join(', ')}.`;
}

/** Hinweis, wenn die Options-Quote bei VVL unter dem Ziel liegt (erst ab 3 VVL im Monat sinnvoll) */
function optionLine(m: MonthStats, s: Settings): string {
  if (!m.vvlPlusBehind || m.vvlPlusQuote === null || (m.sums.cnt[VVL_ID] ?? 0) < 3) return '';
  return `VVL mit Option erst ${Math.round(m.vvlPlusQuote * 100)} % (Ziel ${s.vvlPlus} %) – bei der nächsten VVL Option anbieten.`;
}

/** Freundliche Tages-Ansage – regelbasiert, offline, ohne Kundendaten. */
export function coach(k: string, days: DayMap, s: Settings, ym: string, now = new Date()): CoachMsg {
  const d = liveDay(days[k]);
  const m = monthStats(ym, days, s, k);
  const base = { focus: [] as FocusItem[], ticketsHave: 0, ticketsNeed: null as number | null };

  if (d?.frei) return { ...base, title: 'Heute frei 🌴', text: 'Erhol dich gut. Morgen geht’s weiter.', tone: 'calm' };
  if (!isWorkday(k, s.sat, s.state)) {
    return { ...base, title: holidayName(k, s.state) ?? 'Kein Arbeitstag', text: 'Heute gibt’s kein Soll. Was du trotzdem machst, ist Bonus.', tone: 'calm' };
  }
  const targets = dayTargets(k, days, s);
  if (!targets) {
    return { ...base, title: `${greet(now.getHours())}!`, text: 'Trag unter „Mehr“ deine Monatsziele ein, dann zeige ich dir jeden Tag, was fehlt.', tone: 'calm' };
  }

  const have = (key: string) => (d ? actualFor(key, d, s) : 0);
  const items: FocusItem[] = targets.map((t) => ({ key: t.key, label: t.label, have: Math.round(have(t.key)), need: t.target, euro: t.key === 'prov' }));
  const open = items.filter((i) => i.have < i.need);
  const tk = items.find((i) => i.key === 'tickets');
  // Wichtigstes zuerst: Tickets, dann Kategorien mit dem größten Rest, Provision zuletzt
  const focus = [...open].sort((a, b) => (a.key === 'tickets' ? -1 : b.key === 'tickets' ? 1 : a.euro ? 1 : b.euro ? -1 : (b.need - b.have) - (a.need - a.have)));
  const out = { focus, ticketsHave: tk?.have ?? 0, ticketsNeed: tk?.need ?? null };

  const ticketRow = m.goals.find((g) => g.key === 'tickets');
  const gap = ticketRow ? Math.round(ticketRow.ist - ticketRow.soll) : 0;
  const push = pushLine(m);
  const opt = optionLine(m, s);
  const bn = bottleneck(m);

  if (!open.length) {
    const lead = gap > 0 ? `Du bist ${plural(gap, 'Ticket', 'Tickets')} vor Soll.` : 'Jeder weitere Abschluss baut deinen Vorsprung aus.';
    return { ...out, title: 'Tagesziel geschafft! 🎉', text: [lead, opt, push].filter(Boolean).join(' '), tone: 'good' };
  }
  const started = items.some((i) => i.have > 0);
  if (!started) {
    const t = tk ? `Heute sind ${plural(tk.need, 'Ticket', 'Tickets')} dran.` : 'Neuer Tag, neue Chance.';
    const behind = gap < 0 ? ` Du liegst ${plural(-gap, 'Ticket', 'Tickets')} hinter Soll – heute holst du auf.` : ' Der erste Abschluss ist der wichtigste.';
    const fokus = bn ? ` Fokus: ${bn.row.label} ist dein Engpass im Monat.` : '';
    return { ...out, title: `${greet(now.getHours())}!`, text: t + behind + fokus, tone: gap < 0 ? 'warn' : 'go' };
  }
  // Hebel: zuerst der Engpass des Monats (wenn heute noch offen), sonst die Kategorie mit dem größten Tagesrest
  const bnItem = bn ? focus.find((f) => f.key === bn.row.key) : undefined;
  const lever = bnItem ?? focus.find((f) => f.key !== 'tickets' && !f.euro);
  const leverTxt = !lever ? '' : bnItem && bn
    ? `Engpass im Monat: ${lever.label} (${bn.row.ist}/${bn.row.ziel}${bn.row.forecast !== null ? `, Prognose ${Math.round(bn.row.forecast)}` : ''}) – heute noch ${lever.need - lever.have}.`
    : `Als Nächstes: ${lever.label} – heute noch ${lever.need - lever.have}.`;
  if (tk && tk.have >= tk.need) {
    return { ...out, title: 'Tickets im Kasten ✓', text: [leverTxt || 'Fast perfekt – nur noch die Provision.', opt, push].filter(Boolean).join(' '), tone: 'good' };
  }
  const left = tk ? tk.need - tk.have : 0;
  const title = tk ? (left <= 2 ? `Nur noch ${plural(left, 'Ticket', 'Tickets')}!` : `Noch ${plural(left, 'Ticket', 'Tickets')} bis zum Tagesziel`) : 'Weiter so!';
  return { ...out, title, text: [leverTxt || (gap >= 0 ? 'Du liegst im Soll.' : ''), opt, push].filter(Boolean).join(' ') || 'Stark, dranbleiben!', tone: 'go' };
}
