import { type ReactNode, useMemo, useState } from 'react';
import type { Store } from '../App';
import { type Category, type Day, VVL_ID, catCount, count, dayHours, emptyDay, goal, hasCat, liveDay, pushKey } from '../lib/model';
import { MONTHS, dow, parseKey } from '../lib/dates';
import { dayProv, monthStats } from '../lib/calc';
import { coach } from '../lib/coach';
import { streak } from '../lib/gamify';
import { haptic } from '../lib/haptics';
import { copyText } from '../lib/clip';
import { dayShareText } from '../lib/share';
import { CountUp, Ring } from '../fx';
import { fmtEur, fmtH } from '../components';

const WD_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const eur0 = (n: number) => fmtEur(Math.round(n));

interface Pop { id: string; n: number; txt: string }

export function Today({ store, openDay }: { store: Store; openDay: (k: string) => void }) {
  const { days, today } = store;
  const ym = store.period(today);
  const s = store.settingsFor(ym);
  const d: Day = liveDay(days[today]) ?? emptyDay();
  const m = useMemo(() => monthStats(ym, days, s, today), [ym, days, s, today]);
  const c = useMemo(() => coach(today, days, s, ym, new Date()), [today, days, s, ym]);
  const st = useMemo(() => streak(days, store.ctx, today), [days, store.ctx, today]);
  const [pops, setPops] = useState<Pop[]>([]);

  const unlocked = !!m.push?.unlocked;
  const euroFor = (cat: Category) => {
    const push = s.rates[pushKey(cat.id)] ?? 0;
    return unlocked && push > 0 ? push : s.rates[cat.id] ?? 0;
  };

  const add = (id: string, label: string, euro: number, delta = 1) => {
    haptic();
    const n = Date.now() + Math.random();
    if (delta > 0) {
      setPops((p) => [...p, { id, n, txt: euro > 0 ? `+${fmtEur(euro)}` : '+1' }]);
      setTimeout(() => setPops((p) => p.filter((x) => x.n !== n)), 900);
    }
    void store.bump(today, (x) => ({ ...x, cnt: { ...x.cnt, [id]: Math.max(0, (x.cnt[id] ?? 0) + delta) } }), delta < 0);
    if (delta > 0) store.toast(`+1 ${label}`, { label: 'Rückgängig', run: () => add(id, label, 0, -1) });
  };
  const addAct = (k: 'anrufe' | 'termine' | 'vvlplus', label: string) => {
    haptic();
    void store.bump(today, (x) => ({ ...x, [k]: x[k] + 1 }), true);
    store.toast(`+1 ${label}`, { label: 'Rückgängig', run: () => { void store.bump(today, (x) => ({ ...x, [k]: Math.max(0, x[k] - 1) }), true); } });
  };

  const tile = (id: string, label: string, value: number, euro: number, sub?: ReactNode, done?: boolean) => (
    <button type="button" key={id} className={`qt${done ? ' done' : ''}`} onClick={() => add(id, label, euro)} aria-label={`${label} plus 1`}>
      <span className="qt-label">{label}</span>
      <span className="qt-count num" key={value}>{value}</span>
      {sub && <span className="qt-sub">{sub}</span>}
      <span className="qt-plus" aria-hidden="true">+</span>
      {pops.filter((p) => p.id === id).map((p) => <span key={p.n} className="pop num">{p.txt}</span>)}
    </button>
  );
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

      {d.frei ? (
        <section className="card center">
          <p className="big">Frei 🌴</p>
          <button type="button" className="btn" onClick={() => store.bump(today, (x) => ({ ...x, frei: false }), true)}>Doch gearbeitet</button>
        </section>
      ) : (
        <>
          {groups.map((g, i) => Array.isArray(g) ? (
            <div className="qgrid" key={`g${i}`}>
              {g.map((cat) => tile(cat.id, cat.label, catCount(d, cat), euroFor(cat), monthSub(cat), goal(s.goals, cat.id) > 0 && (m.sums.cnt[cat.id] ?? 0) >= goal(s.goals, cat.id)))}
            </div>
          ) : (
            <section className="qgroup" key={g.id}>
              <div className="qgroup-head">
                <b>{g.label}</b>
                <span className="muted"><span className="num strong">{catCount(d, g)}</span> heute · {monthSub(g)}</span>
              </div>
              <div className="qgrid">
                {g.tariffs!.map((t) => tile(t.id, t.label, count(d, t.id), euroFor(g)))}
                {count(d, g.id) > 0 && tile(g.id, `${g.label} (ohne Tarif)`, count(d, g.id), euroFor(g))}
              </div>
            </section>
          ))}

          <div className="qgrid three">
            <button type="button" className="qt small" onClick={() => addAct('anrufe', 'Anruf')}><span className="qt-label">Anrufe</span><span className="qt-count num" key={d.anrufe}>{d.anrufe}</span></button>
            <button type="button" className="qt small" onClick={() => addAct('termine', 'Termin')}><span className="qt-label">Termine</span><span className="qt-count num" key={d.termine}>{d.termine}</span></button>
            {hasCat(s, VVL_ID) && <button type="button" className="qt small" onClick={() => addAct('vvlplus', 'VVL mit Zusatz')}><span className="qt-label">VVL+</span><span className="qt-count num" key={d.vvlplus}>{d.vvlplus}</span></button>}
          </div>

          {s.basics.length > 0 && (
            <div className="chips" role="group" aria-label="Basics">
              {s.basics.map((b) => {
                const on = !!d.checks[b.id];
                return (
                  <button type="button" key={b.id} className={`chip${on ? ' on' : ''}`} aria-pressed={on}
                    onClick={() => { haptic(); void store.bump(today, (x) => ({ ...x, checks: { ...x.checks, [b.id]: !x.checks[b.id] } }), true); }}>
                    {on ? '✓ ' : ''}{b.label}
                  </button>
                );
              })}
            </div>
          )}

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
      <p className="small muted center">Tippen = +1 · Vertippt? „Rückgängig“ unten oder „Details & Korrektur“</p>
    </div>
  );
}
