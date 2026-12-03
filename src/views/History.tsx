import { useMemo, useState } from 'react';
import type { Store } from '../App';
import { fmtDayLong, fmtMonth } from '../lib/dates';
import { records, streak } from '../lib/gamify';
import { fmtEur } from '../components';
import { MonthTable } from './MonthTable';
import { Weekdays } from './Weekdays';

type View = 'tabelle' | 'woche' | 'rekorde';

export function History({ store, month, setMonth, openDay }: { store: Store; month: string; setMonth: (m: string) => void; openDay: (k: string) => void }) {
  const [view, setView] = useState<View>('tabelle');
  return (
    <div className="stack">
      <div className="seg three">
        {([['tabelle', 'Tabelle'], ['woche', 'Wochentage'], ['rekorde', 'Rekorde']] as [View, string][]).map(([id, l]) => (
          <button type="button" key={id} className={view === id ? 'on' : ''} onClick={() => setView(id)}>{l}</button>
        ))}
      </div>
      {view === 'tabelle' && <MonthTable store={store} month={month} setMonth={setMonth} openDay={openDay} />}
      {view === 'woche' && <Weekdays store={store} month={month} setMonth={setMonth} />}
      {view === 'rekorde' && <Records store={store} />}
    </div>
  );
}

function Records({ store }: { store: Store }) {
  const { days, today, ctx } = store;
  const r = useMemo(() => records(days, ctx, today), [days, ctx, today]);
  const st = useMemo(() => streak(days, ctx, today), [days, ctx, today]);
  const rows: [string, string, string | null][] = [
    ['🔥', 'Aktuelle Serie', `${st.current} ${st.current === 1 ? 'Tag' : 'Tage'}`],
    ['🏅', 'Beste Serie', `${st.best} ${st.best === 1 ? 'Tag' : 'Tage'}`],
    ['🎯', 'Meiste Tickets an einem Tag', r.dayTickets ? `${r.dayTickets.n} · ${fmtDayLong(r.dayTickets.k)}` : null],
    ['💶', 'Beste Tagesprovision', r.dayProv ? `${fmtEur(Math.round(r.dayProv.v))} · ${fmtDayLong(r.dayProv.k)}` : null],
    ['🏆', 'Bester Monat', r.monthProv ? `${fmtEur(Math.round(r.monthProv.v))} · ${fmtMonth(r.monthProv.ym)}` : null],
  ];
  return (
    <section className="card">
      <div className="card-head"><h2>Deine Rekorde</h2></div>
      <div className="records">
        {rows.map(([icon, label, val]) => (
          <div className="rec" key={label}>
            <span className="rec-i" aria-hidden="true">{icon}</span>
            <span className="rec-l">{label}</span>
            <b className="num">{val ?? '–'}</b>
          </div>
        ))}
      </div>
      <p className="small muted">Eine Serie zählt Arbeitstage in Folge, an denen du dein Ticket-Tagesziel erreichst. Freie Tage, Sonn- und Feiertage und Tage ohne Eintrag unterbrechen sie nicht.</p>
    </section>
  );
}
