import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import type { Store } from '../App';
import { type Basic, type Category, type Day, VVL_ID, catCount, count, dayHours, emptyDay, findCat, goal, liveDay, pushKey } from '../lib/model';
import { MONTHS, WD_SHORT, dow, isWorkday, parseKey, todayKey } from '../lib/dates';
import { basicsGaps, bottleneck, dayProv, dayTargets, monthStats, tickets } from '../lib/calc';
import { coach } from '../lib/coach';
import { actualFor, streak } from '../lib/gamify';
import { haptic } from '../lib/haptics';
import { copyText } from '../lib/clip';
import { dayShareText } from '../lib/share';
import { AMPEL_TEXT, type Ampel, ampelGoal, ampelProv, ampelToday, provAmpelText, shiftProgress } from '../lib/status';
import { dailyTip } from '../lib/tips';
import { CountUp } from '../fx';
import { fmtEur, fmtH, fmtPct } from '../components';
import { DocToggle, ReportSheet } from './ReportSheet';

const WD_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const eur0 = (n: number) => fmtEur(Math.round(n));

interface Pop { id: string; n: number; txt: string; neg: boolean }
type Act = 'anrufe' | 'termine' | 'vvlplus';

/** Ab wann der Feierabend-Check oben erscheint: 16 Uhr oder 1 Stunde vor Schichtende */
function eveningNow(now: Date, end: string) {
  const mins = now.getHours() * 60 + now.getMinutes();
  if (end) { const [h, m] = end.split(':').map(Number); if (mins >= h * 60 + m - 60) return true; }
  return mins >= 16 * 60;
}

/** Uhrzeit, die sich jede Minute (und beim Zurückkehren in die App) aktualisiert – für Ampel und Feierabend */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const upd = () => setNow(new Date());
    const t = setInterval(upd, 60_000);
    document.addEventListener('visibilitychange', upd);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', upd); };
  }, []);
  return now;
}

/** Datenbank-Doku = der Basics-Haken „Doku“ (keine neue Speicherung) */
export const findDocBasic = (basics: Basic[]) => basics.find((b) => b.id === 'doku') ?? basics.find((b) => /doku|datenbank/i.test(b.label));

const State = ({ a, text }: { a: Ampel | null; text: string }) => <span className={`kpi-state${a ? ` a-${a}` : ''}`}>{text}</span>;

export function Today({ store, openDay }: { store: Store; openDay: (k: string) => void }) {
  const { days, today } = store;
  const ym = store.period(today);
  const s = store.settingsFor(ym);
  const d: Day = liveDay(days[today]) ?? emptyDay();
  const now = useNow();
  const m = useMemo(() => monthStats(ym, days, s, today), [ym, days, s, today]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const c = useMemo(() => coach(today, days, s, ym, now), [today, days, s, ym, now.getHours()]);
  const st = useMemo(() => streak(days, store.ctx, today), [days, store.ctx, today]);
  const targets = useMemo(() => dayTargets(today, days, s), [today, days, s]);
  const gaps = useMemo(() => basicsGaps(ym, days, s, today), [ym, days, s, today]);
  const [pops, setPops] = useState<Pop[]>([]);
  const [sheet, setSheet] = useState(false);
  const [tipN, setTipN] = useState(0);
  const closeSheet = useCallback(() => setSheet(false), []);

  const vvlCat = findCat(s, VVL_ID);
  const vvlIds = new Set(vvlCat ? [vvlCat.id, ...(vvlCat.tariffs ?? []).map((t) => t.id)] : []);
  const unlocked = !!m.push?.unlocked;
  const euroFor = (cat: Category) => {
    const push = s.rates[pushKey(cat.id)] ?? 0;
    return unlocked && push > 0 ? push : s.rates[cat.id] ?? 0;
  };

  // ---- Eingabe: +1 / −1 mit sofortigem Feedback (Haptik, Aufleuchten, Zähler-Sprung, „+X €“) ----
  const sign = (delta: number) => (delta > 0 ? '+1' : '−1');
  const pop = (id: string, delta: number, euro: number) => {
    const n = Date.now() + Math.random();
    const txt = euro > 0 ? `${delta > 0 ? '+' : '−'}${fmtEur(euro)}` : sign(delta);
    setPops((p) => [...p, { id, n, txt, neg: delta < 0 }]);
    setTimeout(() => setPops((p) => p.filter((x) => x.n !== n)), 900);
  };
  /** Zähler ±1. Nur Plus kann eine Feier auslösen; Rückgängig läuft still. Schreibt immer in den echten heutigen Tag. */
  const change = (id: string, label: string, euro: number, delta: number, undoable = true) => {
    haptic();
    if (undoable) pop(id, delta, euro);
    void store.bump(todayKey(), (x) => ({ ...x, cnt: { ...x.cnt, [id]: Math.max(0, (x.cnt[id] ?? 0) + delta) } }), delta < 0 || !undoable);
    if (!undoable) return;
    const undo = { label: 'Rückgängig', run: () => change(id, label, euro, -delta, false) };
    // VVL: Option mit einem Tipp gleich dazu erfassen (Quote „VVL mit Option“)
    if (delta > 0 && vvlIds.has(id)) store.toast(`+1 ${label}`, { label: '+ Option', primary: true, run: () => changeAct('vvlplus', 'VVL mit Option', 1) }, undo);
    else store.toast(`${sign(delta)} ${label}`, undo);
  };
  const changeAct = (k: Act, label: string, delta: number, undoable = true) => {
    haptic();
    if (undoable) pop(k, delta, 0);
    void store.bump(todayKey(), (x) => ({ ...x, [k]: Math.max(0, x[k] + delta) }), true);
    if (undoable) store.toast(`${sign(delta)} ${label}`, { label: 'Rückgängig', run: () => changeAct(k, label, -delta, false) });
  };

  const tile = (id: string, label: string, value: number, step: (delta: number) => void, o: { sub?: ReactNode; done?: boolean } = {}) => {
    const mine = pops.filter((p) => p.id === id);
    return (
      <div key={id} className={`qt${o.done ? ' done' : ''}`}>
        <div className="qt-top">
          <span className="qt-label">{label}</span>
          <span className="qt-count num" key={value}>{value}</span>
        </div>
        {o.sub && <span className="qt-sub">{o.sub}</span>}
        <div className="qt-btns">
          <button type="button" className="qb minus" onClick={() => step(-1)} disabled={value <= 0} aria-label={`${label} minus 1`}>−1</button>
          <button type="button" className="qb plus" onClick={() => step(1)} aria-label={`${label} plus 1`}>+1</button>
        </div>
        {mine.slice(-1).map((p) => <span key={`f${p.n}`} className={`qt-flash${p.neg ? ' neg' : ''}`} aria-hidden="true" />)}
        {mine.map((p) => <span key={p.n} className={`pop num${p.neg ? ' neg' : ''}`} aria-hidden="true">{p.txt}</span>)}
      </div>
    );
  };
  const catTile = (id: string, label: string, value: number, euro: number, sub?: ReactNode, done?: boolean) =>
    tile(id, label, value, (delta) => change(id, label, euro, delta), { sub, done });
  const actTile = (k: Act, label: string, short: string, sub?: ReactNode) => tile(k, label, d[k], (delta) => changeAct(k, short, delta), { sub });
  const optSub = m.vvlPlusQuote !== null && (m.sums.cnt[VVL_ID] ?? 0) > 0
    ? <span className={m.vvlPlusBehind ? 'red' : m.vvlPlusTarget !== null ? 'good' : undefined}>Monat {fmtPct(m.vvlPlusQuote)}{m.vvlPlusTarget !== null ? ` / ${s.vvlPlus} %` : ''}</span>
    : undefined;
  const monthSub = (cat: Category) => {
    const ist = m.sums.cnt[cat.id] ?? 0, ziel = goal(s.goals, cat.id);
    if (!ziel) return <>Monat {ist}</>;
    return <><span className="mini"><i style={{ width: `${Math.min(100, (ist / ziel) * 100)}%` }} /></span>{ist}/{ziel}{ist >= ziel ? ' ✓' : ''}</>;
  };

  // ---- Kennzahlen mit Ampel ----
  const provMin = goal(s.goals, 'provMin'), provMax = goal(s.goals, 'provMax');
  const provTop = Math.max(provMin, provMax);
  const provA = ampelProv(m, s);
  const provSub = provTop <= 0 ? 'Provisionsziele unter „Mehr“ eintragen'
    : provMin > 0 && m.prov < provMin ? `noch ${eur0(provMin - m.prov)} bis Minimum`
    : provMax > provMin && m.prov < provMax ? `Minimum ✓ · noch ${eur0(provMax - m.prov)} bis Ziel`
    : 'Ziel erreicht ✓';
  const provToday = dayProv(d, s);
  const tkHave = tickets(d, s);
  const tkNeed = targets?.find((t) => t.key === 'tickets')?.target ?? null;
  const todayA = d.frei ? null : ampelToday(tkHave, tkNeed, shiftProgress(now, d.start || s.hours.start, d.end || s.hours.end));
  const todayState = d.frei ? 'frei' : tkNeed === null ? 'kein Tagesziel' : tkHave >= tkNeed ? 'Ziel ✓' : AMPEL_TEXT[todayA ?? 'green'];
  const need = m.goals.map((r) => {
    const t = targets?.find((x) => x.key === r.key);
    const have = t ? actualFor(r.key, d, s) : 0;
    return { key: r.key, label: r.label, rest: r.rest, a: ampelGoal(r), today: t ? Math.max(0, t.target - Math.round(have)) : null, todayDone: !!t && have >= t.target };
  });

  // ---- Coach-Zeile & Tages-Impuls ----
  const bn = m.isCurrent ? bottleneck(m) : null;
  const tip = dailyTip({
    date: today,
    bottleneck: bn ? { id: bn.row.key, label: bn.row.label } : null,
    optionBehind: m.vvlPlusBehind && (m.sums.cnt[VVL_ID] ?? 0) >= 3,
  }, tipN);

  // ---- Feierabend: Datenbank-Doku + Basics + Live-Report ----
  const toggleCheck = (id: string) => { haptic(); void store.bump(todayKey(), (x) => ({ ...x, checks: { ...x.checks, [id]: !x.checks[id] } }), true); };
  const docBasic = findDocBasic(s.basics);
  const otherBasics = s.basics.filter((b) => b !== docBasic);
  const workday = !d.frei && isWorkday(today, s.sat, s.state);
  const evening = workday && eveningNow(now, d.end || s.hours.end);
  const basicsDone = s.basics.every((b) => d.checks[b.id]);
  const doc = docBasic ? { on: !!d.checks[docBasic.id], toggle: () => toggleCheck(docBasic.id), bonus: s.bonus } : undefined;
  const feierabend = !d.frei && (
    <section className={`card fa${evening ? (basicsDone ? ' done' : ' due') : ''}`} aria-label="Feierabend">
      <div className="fa-head">
        <b>{evening ? '🛡️ Feierabend-Check' : 'Feierabend'}</b>
        {s.bonus > 0 && <span className="muted small0">{fmtEur(s.bonus)} Prämie</span>}
      </div>
      {doc && <DocToggle on={doc.on} onClick={doc.toggle} bonus={doc.bonus} due={evening} />}
      {otherBasics.length > 0 && (
        <div className="chips" role="group" aria-label="Basics">
          {otherBasics.map((b) => {
            const on = !!d.checks[b.id];
            return <button type="button" key={b.id} className={`chip${on ? ' on' : ''}`} aria-pressed={on} onClick={() => toggleCheck(b.id)}>{on ? '✓ ' : ''}{b.label}</button>;
          })}
        </div>
      )}
      <button type="button" className="btn report-btn" onClick={() => { haptic(); setSheet(true); }}>📋 Live-Report-Übertrag</button>
    </section>
  );

  const lastGap = gaps.length ? gaps[gaps.length - 1] : null;
  const premium = s.bonus > 0 ? ` · ${fmtEur(s.bonus)} Prämie` : '';
  const short = (k: string) => { const p = parseKey(k); return `${WD_SHORT[dow(k)]} ${String(p.d).padStart(2, '0')}.${String(p.m).padStart(2, '0')}.`; };

  // Kategorien ohne Tarife gesammelt, Kategorien mit Tarifen als eigene Gruppe
  const groups: (Category[] | Category)[] = [];
  for (const cat of s.cats) {
    if (cat.tariffs?.length) groups.push(cat);
    else if (Array.isArray(groups[groups.length - 1])) (groups[groups.length - 1] as Category[]).push(cat);
    else groups.push([cat]);
  }

  const { d: dd, m: mm } = parseKey(today);
  const hrs = dayHours(d);
  const std = s.hours.start && s.hours.end;

  return (
    <div className="stack today">
      <header className="today-head">
        <div>
          <div className="muted small0">{WD_LONG[dow(today)]}, {dd}. {MONTHS[mm - 1]}</div>
          <h1>Heute</h1>
        </div>
        <div className={`streak${st.current > 0 ? ' on' : ''}`} title={`Beste Serie: ${st.best}`}>
          <span className="flame" aria-hidden="true">🔥</span>
          <span className="num">{st.current}</span>
          <small>{st.current === 1 ? 'Tag' : 'Tage'} Serie</small>
        </div>
      </header>

      <section className="card cockpit">
        <div className="kpis">
          <div className={`kpi${provA ? ` a-${provA}` : ''}`}>
            <div className="kpi-label"><span>Provision brutto</span>{provA && <State a={provA} text={provAmpelText(provA, s)} />}</div>
            <b className="kpi-big num"><CountUp value={m.prov} format={eur0} /></b>
            {provTop > 0 && (
              <div className="kbar" aria-hidden="true">
                <i style={{ width: `${Math.min(100, (m.prov / provTop) * 100)}%` }} />
                {provMin > 0 && provMin < provTop && <span className="kmark" style={{ left: `${(provMin / provTop) * 100}%` }} />}
              </div>
            )}
            <span className="kpi-sub">{provSub}</span>
          </div>
          <div className={`kpi${todayA ? ` a-${todayA}` : ''}`}>
            <div className="kpi-label"><span>Heute</span><State a={todayA} text={todayState} /></div>
            <b className="kpi-big num">{tkHave}{tkNeed !== null && <small>/{tkNeed}</small>}<small> Tickets</small></b>
            {tkNeed !== null && tkNeed > 0 && (
              <div className="kbar" aria-hidden="true"><i style={{ width: `${Math.min(100, (tkHave / tkNeed) * 100)}%` }} /></div>
            )}
            <span className="kpi-sub"><CountUp value={provToday} format={eur0} /> heute{st.todayDone ? ' · Serie ✓' : ''}</span>
          </div>
        </div>

        {need.length > 0 && (
          <div className="need">
            <div className="need-head">
              <span>Restbedarf bis Monatsziel</span>
              <span className="legend" aria-hidden="true"><i className="a-green" />im Plan <i className="a-yellow" />knapp <i className="a-red" />Rückstand</span>
            </div>
            <div className="need-grid">
              {need.map((r) => (
                <div key={r.key} className={`need-cell a-${r.a}`} aria-label={`${r.label}: ${r.rest > 0 ? `noch ${r.rest} im Monat` : 'erreicht'}, ${AMPEL_TEXT[r.a]}`}>
                  <span className="need-label">{r.label}</span>
                  <b className="num">{r.rest > 0 ? r.rest : '✓'}</b>
                  <small>{r.today === null ? (r.rest > 0 ? 'offen' : 'erreicht') : r.todayDone ? 'heute ✓' : `heute ${r.today}`}</small>
                </div>
              ))}
            </div>
          </div>
        )}

        <p className="coach-line" aria-live="polite"><b>{c.title}</b>{c.text && <><br />{c.text}</>}</p>
        <button type="button" className="tip" onClick={() => setTipN((n) => n + 1)} aria-label={`Impuls: ${tip} – antippen für den nächsten`}>
          <span aria-hidden="true">💡</span><span>{tip}</span><span className="tip-next" aria-hidden="true">›</span>
        </button>
      </section>

      {lastGap && (
        <button type="button" className="card gap-hint" onClick={() => openDay(lastGap.k)}>
          <b>⚠️ {short(lastGap.k)}: {lastGap.unrecorded ? 'nicht erfasst' : lastGap.missing.length === s.basics.length ? 'Basics nicht abgehakt' : `${lastGap.missing.join(', ')} fehlt`}</b>
          <span>{lastGap.unrecorded ? 'Nachtragen oder als frei markieren' : 'Nachtragen, falls erledigt'}{gaps.length > 1 ? ` · ${gaps.length} Tage offen` : ''}{premium} →</span>
        </button>
      )}

      {evening && feierabend}

      {d.frei ? (
        <section className="card center">
          <p className="big">Frei 🌴</p>
          <button type="button" className="btn" onClick={() => store.bump(today, (x) => ({ ...x, frei: false }), true)}>Doch gearbeitet</button>
        </section>
      ) : (
        <>
          {groups.map((g, i) => Array.isArray(g) ? (
            <div className="qgrid" key={`g${i}`}>
              {g.map((cat) => catTile(cat.id, cat.label, catCount(d, cat), euroFor(cat), monthSub(cat), goal(s.goals, cat.id) > 0 && (m.sums.cnt[cat.id] ?? 0) >= goal(s.goals, cat.id)))}
            </div>
          ) : (
            <section className="qgroup" key={g.id}>
              <div className="qgroup-head">
                <b>{g.label}</b>
                <span className="muted"><span className="num strong">{catCount(d, g)}</span> heute · {monthSub(g)}</span>
              </div>
              <div className="qgrid">
                {g.tariffs!.map((t) => catTile(t.id, t.label, count(d, t.id), euroFor(g)))}
                {count(d, g.id) > 0 && catTile(g.id, `${g.label} (ohne Tarif)`, count(d, g.id), euroFor(g))}
              </div>
            </section>
          ))}

          <div className="qgrid">
            {vvlCat && actTile('vvlplus', 'VVL mit Option', 'VVL mit Option', optSub)}
            {actTile('anrufe', 'Anrufe', 'Anruf')}
            {actTile('termine', 'Termine', 'Termin')}
          </div>

          {!evening && feierabend}

          {hrs > 0 ? (
            <button type="button" className="chip wide" onClick={() => openDay(today)}>⏱ {d.start}–{d.end} · {fmtH(hrs)} · {fmtEur(Math.round(provToday / hrs))}/h</button>
          ) : std ? (
            <button type="button" className="chip wide" onClick={() => { haptic(); void store.bump(today, (x) => ({ ...x, start: s.hours.start, end: s.hours.end, pause: x.pause || s.hours.pause }), true); }}>
              ⏱ Schicht {s.hours.start}–{s.hours.end} eintragen
            </button>
          ) : null}
        </>
      )}

      <div className="row actions">
        <button type="button" className="btn" onClick={() => openDay(today)}>Details & Korrektur</button>
        <button type="button" className="btn ghost" onClick={async () => store.toast((await copyText(dayShareText(today, days, s, today))) ? 'Tagesstand kopiert' : 'Kopieren fehlgeschlagen')}>Für Chat kopieren</button>
      </div>
      <p className="small muted center">„+1“ / „−1“ auf jeder Kachel · Vertippt? „Rückgängig“ unten oder „Details & Korrektur“</p>

      {sheet && <ReportSheet k={today} d={d} s={s} m={m} onClose={closeSheet} toast={store.toast} doc={doc} />}
    </div>
  );
}
