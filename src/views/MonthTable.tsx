import type { Store } from '../App';
import { addMonths, dow, fmtMonth, holidayName, isWorkday, monthKeys, parseKey, WD_SHORT } from '../lib/dates';
import { checkCount, dayProv, monthStats, tickets } from '../lib/calc';
import { liveDay } from '../lib/model';
import { MonthNav, fmtEur } from '../components';

export function MonthTable({ store, month, setMonth, openDay }: { store: Store; month: string; setMonth: (m: string) => void; openDay: (k: string) => void }) {
  const { days, today } = store;
  const s = store.settingsFor(month);
  const m = monthStats(month, days, s, today);
  return (
    <div className="stack">
      <MonthNav label={fmtMonth(month)} onPrev={() => setMonth(addMonths(month, -1))} onNext={() => setMonth(addMonths(month, 1))} />
      <div className="tablewrap">
        <table className="tbl num">
          <thead>
            <tr><th>Tag</th><th>Tick.</th><th>NEU</th><th>VVL</th><th>DSL</th><th>KV</th><th>Handy</th><th>VVL+</th><th>Anr.</th><th>€</th><th>Basics</th></tr>
          </thead>
          <tbody>
            {monthKeys(month).map((k) => {
              const d = liveDay(days[k]);
              const off = !isWorkday(k, s.sat);
              return (
                <tr key={k} className={`${off ? 'off' : ''}${k === today ? ' today' : ''}`} onClick={() => openDay(k)} title={holidayName(k)}>
                  <td>{WD_SHORT[dow(k)]} {parseKey(k).d}.</td>
                  {d && !d.frei ? (
                    <>
                      <td><b>{tickets(d, s)}</b></td><td>{d.neu}</td><td>{d.vvl}</td><td>{d.dsl}</td><td>{d.kv}</td><td>{d.handy}</td><td>{d.vvlplus}</td><td>{d.anrufe}</td>
                      <td>{Math.round(dayProv(d, s.rates))}{d.prov === null ? '*' : ''}</td>
                      <td>{checkCount(d)}/5</td>
                    </>
                  ) : d?.frei ? (
                    <td colSpan={10} className="muted">frei</td>
                  ) : (
                    <td colSpan={10} className="muted">{holidayName(k) ?? ''}</td>
                  )}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td>Σ</td><td><b>{m.sums.tickets}</b></td><td>{m.sums.neu}</td><td>{m.sums.vvl}</td><td>{m.sums.dsl}</td><td>{m.sums.kv}</td><td>{m.sums.handy}</td><td>{m.sums.vvlplus}</td><td>{m.sums.anrufe}</td>
              <td>{Math.round(m.prov)}</td><td>{m.basics.allFive}/{m.basics.counted}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="small muted">* = geschätzt (kein Report-Wert). Summe Provision: {fmtEur(m.prov)}. Zeile antippen öffnet den Tag.</p>
    </div>
  );
}
