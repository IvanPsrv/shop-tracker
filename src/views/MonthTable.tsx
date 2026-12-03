import type { Store } from '../App';
import { addMonths, dow, fmtMonth, fmtRange, holidayName, isWorkday, parseKey, periodKeys, WD_SHORT } from '../lib/dates';
import { checkCount, dayProv, monthStats, tickets } from '../lib/calc';
import { VVL_ID, catCount, dayHours, hasCat, liveDay } from '../lib/model';
import { MonthNav, fmt1, fmtEur } from '../components';

export function MonthTable({ store, month, setMonth, openDay }: { store: Store; month: string; setMonth: (m: string) => void; openDay: (k: string) => void }) {
  const { days, today } = store;
  const s = store.settingsFor(month);
  const m = monthStats(month, days, s, today);
  const plus = hasCat(s, VVL_ID);
  const nb = s.basics.length;
  const hrsCol = m.hours.days > 0;
  const cols = 2 + s.cats.length + (plus ? 1 : 0) + 1 + (nb ? 1 : 0) + (hrsCol ? 1 : 0);
  const cross = s.periodStart > 1;
  return (
    <div className="stack">
      <MonthNav label={fmtMonth(month)} sub={fmtRange(month, s.periodStart)} onPrev={() => setMonth(addMonths(month, -1))} onNext={() => setMonth(addMonths(month, 1))} />
      <div className="tablewrap">
        <table className="tbl num">
          <thead>
            <tr>
              <th>Tag</th><th>Tick.</th>
              {s.cats.map((c) => <th key={c.id}>{c.label}</th>)}
              {plus && <th>VVL+</th>}<th>Anr.</th><th>€</th>{hrsCol && <th>Std.</th>}{nb > 0 && <th>Basics</th>}
            </tr>
          </thead>
          <tbody>
            {periodKeys(month, s.periodStart).map((k) => {
              const d = liveDay(days[k]);
              const off = !isWorkday(k, s.sat, s.state);
              const hol = holidayName(k, s.state);
              const { d: dd, m: mm } = parseKey(k);
              return (
                <tr key={k} className={`${off ? 'off' : ''}${k === today ? ' today' : ''}`} onClick={() => openDay(k)} title={hol}>
                  <td>{WD_SHORT[dow(k)]} {dd}.{cross ? `${mm}.` : ''}</td>
                  {d && !d.frei ? (
                    <>
                      <td><b>{tickets(d, s)}</b></td>
                      {s.cats.map((c) => <td key={c.id}>{catCount(d, c)}</td>)}
                      {plus && <td>{d.vvlplus}</td>}<td>{d.anrufe}</td>
                      <td>{Math.round(dayProv(d, s))}{d.prov === null ? '*' : ''}</td>
                      {hrsCol && <td>{dayHours(d) ? fmt1(dayHours(d)) : ''}</td>}
                      {nb > 0 && <td>{checkCount(d, s)}/{nb}</td>}
                    </>
                  ) : d?.frei ? (
                    <td colSpan={cols} className="muted">frei</td>
                  ) : (
                    <td colSpan={cols} className="muted">{hol ?? ''}</td>
                  )}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td>Σ</td><td><b>{m.sums.tickets}</b></td>
              {s.cats.map((c) => <td key={c.id}>{m.sums.cnt[c.id] ?? 0}</td>)}
              {plus && <td>{m.sums.vvlplus}</td>}<td>{m.sums.anrufe}</td>
              <td>{Math.round(m.prov)}</td>{hrsCol && <td>{fmt1(m.hours.total)}</td>}{nb > 0 && <td>{m.basics.allDone}/{m.basics.counted}</td>}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="small muted">* = geschätzt (kein Report-Wert). Summe Provision: {fmtEur(m.prov)}. Zeile antippen öffnet den Tag.</p>
    </div>
  );
}
