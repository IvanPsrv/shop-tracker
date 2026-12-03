import { type ReactNode, useMemo, useState } from 'react';
import type { Store } from '../App';
import { type Category, type Day, VVL_ID, catCount, count, dayHours, emptyDay, findCat, goal, liveDay, pushKey } from '../lib/model';
import { MONTHS, WD_SHORT, dow, isWorkday, parseKey, todayKey } from '../lib/dates';
import { basicsGaps, dayProv, monthStats } from '../lib/calc';
import { coach } from '../lib/coach';
import { streak } from '../lib/gamify';
import { haptic } from '../lib/haptics';
import { copyText } from '../lib/clip';
import { dayShareText } from '../lib/share';
import { CountUp, Ring } from '../fx';
import { fmtEur, fmtH, fmtPct } from '../components';

const WD_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const eur0 = (n: number) => fmtEur(Math.round(n));

interface Pop { id: string; n: number; txt: string; neg: boolean }
type Act = 'anrufe' | 'termine' | 'vvlplus';

/** Ab wann der Feierabend-Check erscheint: 16 Uhr oder 1 Stunde vor Schichtende */
function eveningNow(now: Date, end: string) {
  const mins = now.getHours() * 60 + now.getMinutes();
  if (end) { const [h, m] = end.split(':').map(Number); if (mins >= h * 60 + m - 60) return true; }
  return mins >= 16 * 60;
}

export function Today({ store, openDay }: { store: Store; openDay: (k: string) => void }) {
  const { days, today } = store;
  const ym = store.period(today);
  const s = store.settingsFor(ym);
  const d: Day = liveDay(days[today]) ?? emptyDay();
  const m = useMemo(() => monthStats(ym, days, s, today), [ym, days, s, today]);
  const c = useMemo(() => coach(today, days, s, ym, new Date()), [today, days, s, ym]);
  const st = useMemo(() => streak(days, store.ctx, today), [days, store.ctx, today]);
  const [pops, setPops] = useState<Pop[]>([]);

  const gaps = useMemo(() => basicsGaps(ym, days, s, today), [ym, days, s, today]);
  const vvlCat = findCat(s, VVL_ID);
  const vvlIds = new Set(vvlCat ? [vvlCat.id, ...(vvlCat.tariffs ?? []).map((t) => t.id)] : []);
  const unlocked = !!m.push?.unlocked;
  const euroFor = (cat: Category) => {
    const push = s.rates[pushKey(cat.id)] ?? 0;
    return unlocked && push > 0 ? push : s.rates[cat.id] ?? 0;
  };

  const sign = (delta: number) => (delta > 0 ? '+1' : '−1');
  const pop = (id: string, delta: number, euro: number) => {
    const n = Date.now() + Math.random();
    const txt = euro > 0 ? `${delta > 0 ? '+' : '−'}${fmtEur(euro)}` : sign(delta);
    setPops((p) => [...p, { id, n, txt, neg: delta < 0 }]);
    setTimeout(() => setPops((p) => p.filter((x) => x.n !== n)), 900);
  };
  /** Zähler ±1. Nur Plus kann eine Feier auslösen; Rückgängig läuft still. */
  // Immer in den echten heutigen Tag schreiben (auch wenn die Anzeige nach Mitternacht noch nicht umgeschaltet hat)
  const change = (id: string, label: string, euro: number, delta: number, undoable = true) => {
    haptic();
    const k = todayKey();
    if (undoable) pop(id, delta, euro);
    void store.bump(k, (x) => ({ ...x, cnt: { ...x.cnt, [id]: Math.max(0, (x.cnt[id] ?? 0) + delta) } }), delta < 0 || !undoable);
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

  const tile = (id: string, label: string, value: number, step: (delta: number) => void, o: { sub?: ReactNode; done?: boolean; small?: boolean } = {}) => (
    <div key={id} className={`qt-wrap${o.small ? ' small' : ''}`}>
      <button type="button" className={`qt${o.done ? ' done' : ''}${o.small ? ' small' : ''}`} onClick={() => step(1)} aria-label={`${label} plus 1`}>
        <span className="qt-label">{label}</span>
        <span className="qt-count num" key={value}>{value}</span>
        {o.sub && <span className="qt-sub">{o.sub}</span>}
        <span className="qt-plus" aria-hidden="true">+</span>
        {pops.filter((p) => p.id === id).map((p) => <span key={p.n} className={`pop num${p.neg ? ' neg' : ''}`}>{p.txt}</span>)}
      </button>
      <button type="button" className="qt-minus" onClick={() => step(-1)} disabled={value <= 0} aria-label={`${label} minus 1`}>
        <span aria-hidden="true">−</span>
      </button>
    </div>
  );
  const catTile = (id: string, label: string, value: number, euro: number, sub?: ReactNode, done?: boolean) =>
    tile(id, label, value, (delta) => change(id, label, euro, delta), { sub, done });
  const actTile = (k: Act, label: string, short: string, sub?: ReactNode) => tile(k, label, d[k], (delta) => changeAct(k, short, delta), { small: true, sub });
  const optSub = m.vvlPlusQuote !== null && (m.sums.cnt[VVL_ID] ?? 0) > 0
    ? <span className={m.vvlPlusBehind ? 'red' : m.vvlPlusTarget !== null ? 'good' : undefined}>Monat {fmtPct(m.vvlPlusQuote)}{m.vvlPlusTarget !== null ? ` / ${s.vvlPlus} %` : ''}</span>
    : undefined;

  // Basics: abends (bzw. 1 h vor Schichtende) als Feierabend-Check nach oben; offene Vortage als Hinweis
  const toggleCheck = (id: string) => { haptic(); void store.bump(todayKey(), (x) => ({ ...x, checks: { ...x.checks, [id]: !x.checks[id] } }), true); };
  const basicsOpen = s.basics.filter((b) => !d.checks[b.id]);
  const evening = !d.frei && isWorkday(today, s.sat, s.state) && basicsOpen.length > 0 && eveningNow(new Date(), d.end || s.hours.end);
  const lastGap = gaps.length ? gaps[gaps.length - 1] : null;
  const chips = s.basics.map((b) => {
    const on = !!d.checks[b.id];
    return (
      <button type="button" key={b.id} className={`chip${on ? ' on' : ''}`} aria-pressed={on} onClick={() => toggleCheck(b.id)}>
        {on ? '✓ ' : ''}{b.label}
      </button>
    );
  });
  const premium = s.bonus > 0 ? ` · ${fmtEur(s.bonus)} Prämie` : '';
  const short = (k: string) => { const p = parseKey(k); return `${WD_SHORT[dow(k)]} ${String(p.d).padStart(2, '0')}.${String(p.m).padStart(2, '0')}.`; };
  const monthSub = (cat: Category) => {
    const ist = m.sums.cnt[cat.id] ?? 0, ziel = goal(s.goals, cat.id);
    if (!ziel) return <>Monat {ist}</>;
    return <><span className="mini"><i style={{ width: `${Math.min(100, (ist / ziel) * 100)}%` }} /></span>{ist}/{ziel}{ist >= ziel ? ' ✓' : ''}</>;
  };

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
  const provToday = dayProv(d, s);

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

      <section className={`card coach tone-${c.tone}`} aria-live="polite">
        <div className="coach-row">
          <Ring value={c.ticketsHave} max={c.ticketsNeed ?? Math.max(1, c.ticketsHave)} size={92} stroke={9}>
            <span className="num ring-big">{c.ticketsHave}</span>
            <small>{c.ticketsNeed !== null ? `von ${c.ticketsNeed}` : 'Tickets'}</small>
          </Ring>
          <div className="coach-txt">
            <b>{c.title}</b>
            <p>{c.text}</p>
          </div>
        </div>
        {c.focus.filter((f) => f.key !== 'tickets').length > 0 && (
          <div className="focus">
            {c.focus.filter((f) => f.key !== 'tickets').slice(0, 4).map((f) => (
              <span key={f.key} className="fchip"><b className="num">{f.euro ? `${f.need - f.have} €` : f.need - f.have}</b> {f.label}</span>
            ))}
          </div>
        )}
        <div className="coach-money">
          <span>Heute <b className="num"><CountUp value={provToday} format={eur0} /></b></span>
          <span>Monat <b className="num"><CountUp value={m.prov} format={eur0} /></b></span>
          {st.todayDone && <span className="good">Serie gesichert ✓</span>}
        </div>
      </section>

      {lastGap && (
        <button type="button" className="card gap-hint" onClick={() => openDay(lastGap.k)}>
          <b>⚠️ {short(lastGap.k)}: {lastGap.unrecorded ? 'nicht erfasst' : lastGap.missing.length === s.basics.length ? 'Basics nicht abgehakt' : `${lastGap.missing.join(', ')} fehlt`}</b>
          <span>{lastGap.unrecorded ? 'Nachtragen oder als frei markieren' : 'Nachtragen, falls erledigt'}{gaps.length > 1 ? ` · ${gaps.length} Tage offen` : ''}{premium} →</span>
        </button>
      )}

      {evening && (
        <section className="card evening">
          <div className="evening-head"><b>🛡️ Feierabend-Check</b><span className="muted">{premium.slice(3) || 'Basics'}</span></div>
          <p className="small">Vor dem Gehen abhaken – noch offen: {basicsOpen.map((b) => b.label).join(', ')}</p>
          <div className="chips" role="group" aria-label="Basics">{chips}</div>
        </section>
      )}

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

          <div className="qgrid three">
            {actTile('anrufe', 'Anrufe', 'Anruf')}
            {actTile('termine', 'Termine', 'Termin')}
            {vvlCat && actTile('vvlplus', 'VVL mit Option', 'VVL mit Option', optSub)}
          </div>

          {s.basics.length > 0 && !evening && <div className="chips" role="group" aria-label="Basics">{chips}</div>}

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
      <p className="small muted center">Kachel tippen = +1 · „−“ unten rechts = −1 · Vertippt? „Rückgängig“ oder „Details & Korrektur“</p>
    </div>
  );
}
