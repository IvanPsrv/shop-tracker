import { useState } from 'react';
import type { Store } from '../App';
import { addMonths, fmtMonth, fmtRange, WD_SHORT } from '../lib/dates';
import { VVL_ID, hasCat } from '../lib/model';
import { weekdayAverages } from '../lib/calc';
import { MonthNav, fmt1, fmtPct } from '../components';

export function Weekdays({ store, month, setMonth }: { store: Store; month: string; setMonth: (m: string) => void }) {
  const [all, setAll] = useState(false);
  const rows = weekdayAverages(store.days, (k) => store.settingsFor(store.period(k)), all ? undefined : (k) => store.period(k) === month)
    .filter((r) => store.settings.sat || r.dow !== 6)
    .filter((r) => r.dow !== 0 || r.n > 0);
  const plus = hasCat(store.settings, VVL_ID);
  const hasH = rows.some((r) => r.provPerHour !== null);
  const maxT = Math.max(1, ...rows.map((r) => r.tickets));
  return (
    <div className="stack">
      {!all && <MonthNav label={fmtMonth(month)} sub={fmtRange(month, store.settings.periodStart)} onPrev={() => setMonth(addMonths(month, -1))} onNext={() => setMonth(addMonths(month, 1))} />}
      <div className="seg">
        <button type="button" className={!all ? 'on' : ''} onClick={() => setAll(false)}>Monat</button>
        <button type="button" className={all ? 'on' : ''} onClick={() => setAll(true)}>Alle Daten</button>
      </div>
      <section className="card">
        <h2>Durchschnitt pro Wochentag</h2>
        <table className="tbl num wd">
          <thead><tr><th>Tag</th><th>n</th><th>Ø Tickets</th><th>Ø €</th>{hasH && <th>€/h</th>}{plus && <th>VVL+</th>}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.dow}>
                <td>{WD_SHORT[r.dow]}</td>
                <td className="muted">{r.n}</td>
                <td>
                  <div className="wdbar"><span style={{ width: `${(r.tickets / maxT) * 100}%` }} /></div>
                  {r.n ? fmt1(r.tickets) : '–'}
                </td>
                <td>{r.n ? Math.round(r.prov) : '–'}</td>
                {hasH && <td>{r.provPerHour !== null ? Math.round(r.provPerHour) : '–'}</td>}{plus && <td>{fmtPct(r.vvlPlusQuote)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted">Nur erfasste Arbeitstage, freie Tage zählen nicht.</p>
      </section>
    </div>
  );
}
