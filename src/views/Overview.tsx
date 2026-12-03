import type { Store } from '../App';
import { addMonths, fmtMonth, fmtRange } from '../lib/dates';
import { FORECAST_MIN_DAYS, kvPipeline, monthStats } from '../lib/calc';
import { KV_ID, VVL_ID, goal, hasCat } from '../lib/model';
import { copyText } from '../lib/clip';
import { coachText, monthShareText } from '../lib/share';
import { Bar, MonthNav, Section, fmt1, fmtEur, fmtH, fmtPct } from '../components';

export function Overview({ store, month, setMonth }: { store: Store; month: string; setMonth: (m: string) => void }) {
  const { days, today } = store;
  const s = store.settingsFor(month);
  const m = monthStats(month, days, s, today);
  const g = { provMin: goal(s.goals, 'provMin'), provMax: goal(s.goals, 'provMax'), kv: goal(s.goals, KV_ID) };
  const p = m.plan;
  const vvlSum = m.sums.cnt[VVL_ID] ?? 0;
  const hasProvGoal = g.provMin > 0 || g.provMax > 0;
  const marks: { at: number; label: string }[] = [];
  if (g.provMin > 0) marks.push({ at: g.provMin, label: `Min ${g.provMin}` });
  if (g.provMax > 0) marks.push({ at: g.provMax, label: `Ziel ${g.provMax}` });
  const pipe = m.isCurrent ? kvPipeline(days, today, s) : null;
  const push = m.push;
  const tariffRows = s.cats.flatMap((c) => (c.tariffs ?? []).map((t) => ({ id: t.id, label: t.label, cat: c.label, n: m.sums.tar[t.id] ?? 0 })))
    .filter((r) => r.n > 0).sort((a, b) => b.n - a.n);
  const fc = m.provForecast;
  const copy = async (text: string, ok: string) => store.toast((await copyText(text)) ? ok : 'Kopieren fehlgeschlagen');

  return (
    <div className="stack">
      <MonthNav label={fmtMonth(month)} sub={fmtRange(month, s.periodStart)} onPrev={() => setMonth(addMonths(month, -1))} onNext={() => setMonth(addMonths(month, 1))} />

      <section className="card">
        <div className="muted small">Provision brutto</div>
        <div className={`hero num${m.provBehind ? ' red' : ''}`}>{fmtEur(Math.round(m.prov))}</div>
        {hasProvGoal && <Bar value={m.prov} max={Math.max(g.provMax, g.provMin, m.prov)} soll={g.provMin > 0 ? m.provSoll : undefined} behind={m.provBehind} marks={marks} />}
        {m.provHint && <p className={`hint${m.provBehind ? ' red' : ''}`}>{m.provHint}</p>}
        {fc !== null ? (
          <p className="forecast">
            Hochrechnung Monatsende <b className="num">≈ {fmtEur(Math.round(fc))}</b>
            {g.provMin > 0 && (fc >= g.provMin ? <span> · Minimum ✓</span> : <span className="red"> · Minimum in Gefahr</span>)}
            {g.provMax > 0 && fc >= g.provMax && <span> · Ziel ✓</span>}
          </p>
        ) : m.isCurrent && <p className="small muted">Hochrechnung ab dem {FORECAST_MIN_DAYS}. Arbeitstag</p>}
        <p className="muted small">
          Arbeitstage {p.elapsed}/{p.planned} vergangen · noch {p.remaining} · Soll {Math.round(p.fraction * 100)} %
          {m.provEstimatedDays > 0 && ` · ${m.provEstimatedDays} Tag(e) geschätzt`}
        </p>
      </section>

      <Section title="Ziele">
        {m.goals.length === 0 && <p className="small muted">Noch keine Ziele hinterlegt. Unter „Mehr → Ziele & Provision“ eintragen.</p>}
        {m.goals.map((r) => (
          <div className="goal" key={r.key}>
            <div className="goal-head">
              <span className="goal-label">{r.label}</span>
              <span className={`num goal-val${r.behind ? ' red' : ''}`}>{r.ist}<small>/{r.ziel}</small></span>
            </div>
            <Bar value={r.ist} max={Math.max(r.ziel, r.ist)} soll={r.soll} behind={r.behind} />
            <div className={`small${r.behind ? ' red' : ' muted'}`}>
              {r.rest > 0 ? `noch ${r.rest}${r.perDay !== null ? ` · ${fmt1(r.perDay)} pro Tag` : ''}` : 'erreicht ✓'}
              {r.behind && ` · Soll ${fmt1(r.soll)}`}
              {r.forecast !== null && r.rest > 0 && ` · Prognose ≈ ${Math.round(r.forecast)}`}
            </div>
          </div>
        ))}
      </Section>

      {m.hours.days > 0 && (
        <Section title="Arbeitszeit" right={<span className="num strong">{fmtH(m.hours.total)}</span>}>
          <div className="chain num">
            <div><b>{m.hours.provPerHour !== null ? fmtEur(Math.round(m.hours.provPerHour)) : '–'}</b><small>pro Stunde</small></div>
            <div><b>{m.hours.ticketsPerHour !== null ? fmt1(m.hours.ticketsPerHour) : '–'}</b><small>Tickets/h</small></div>
            {m.hours.saldo !== null && <div><b>{m.hours.saldo >= 0 ? '+' : '−'}{fmtH(Math.abs(m.hours.saldo))}</b><small>Stundenkonto</small></div>}
          </div>
          <p className="small muted">
            {m.hours.days} Tage erfasst · Ø {fmtH(m.hours.total / m.hours.days)} pro Tag
            {m.hours.perDay !== null && ` · Soll ${fmtH(m.hours.perDay)} pro Tag`}
            {m.hours.perDay === null && ' · Für das Stundenkonto: Mehr → Arbeitszeit → Stunden pro Woche'}
          </p>
        </Section>
      )}

      {push && (
        <Section title="PUSH" right={<span className={`num strong${push.unlocked ? '' : ' muted'}`}>{push.unlocked ? `+${fmtEur(Math.round(push.bonus))}` : 'gesperrt'}</span>}>
          <div className="push-gates">
            {push.gates.map((g) => (
              <span key={g.key} className={`pg num${g.done ? ' done' : ''}`}>{g.done ? '✓' : `${g.ist}/${g.ziel}`} {g.label}</span>
            ))}
          </div>
          {push.gates.length === 0 ? (
            <p className="small muted">Trage Monatsziele für deine Kategorien ein. PUSH gilt erst, wenn alle erreicht sind.</p>
          ) : push.unlocked ? (
            <p className="small">Alle Ziele erreicht ✓ PUSH ist freigeschaltet und in der Provision oben enthalten.</p>
          ) : (
            <p className="small">
              Noch offen: {push.gates.filter((g) => !g.done).map((g) => `${g.ziel - g.ist} ${g.label}`).join(', ')}
              {s.pushMode === 'all' && push.potential > 0 && <> · Beim heutigen Stand bringt die Freischaltung sofort <b>+{fmtEur(Math.round(push.potential))}</b>.</>}
            </p>
          )}
          <p className="small muted">
            {push.rows.map((r) => `${r.label} ${fmtEur(r.push)} statt ${fmtEur(r.base)}`).join(' · ')}
            {s.pushMode === 'all' ? ' (für alle Abschlüsse)' : ' (für jeden Abschluss über dem Ziel)'}
          </p>
        </Section>
      )}

      {tariffRows.length > 0 && (
        <Section title="Tarife">
          <table className="tarlist num">
            <tbody>
              {tariffRows.map((r) => <tr key={r.id}><td>{r.label} <small className="muted">{r.cat}</small></td><td><b>{r.n}</b></td></tr>)}
            </tbody>
          </table>
        </Section>
      )}

      {hasCat(s, VVL_ID) && (
      <Section title="VVL mit Zusatz" right={<span className={`num strong${m.vvlPlusBehind ? ' red' : ''}`}>{fmtPct(m.vvlPlusQuote)}</span>}>
        <Bar value={m.sums.vvlplus} max={Math.max(vvlSum, 1)} soll={m.vvlPlusTarget !== null ? vvlSum * m.vvlPlusTarget : undefined} behind={m.vvlPlusBehind} />
        <p className={`small${m.vvlPlusBehind ? ' red' : ' muted'}`}>
          {m.sums.vvlplus} von {vvlSum} VVL
          {m.vvlPlusTarget !== null && ` · Ziel ${s.vvlPlus} % (${Math.ceil(vvlSum * m.vvlPlusTarget)})`}
        </p>
      </Section>
      )}

      {hasCat(s, KV_ID) && (
      <Section title="Rückruf-Kette">
        <div className="chain num">
          <div><b>{m.chain.anrufe}</b><small>Anrufe</small></div><span>→</span>
          <div><b>{m.chain.termine}</b><small>Termine</small></div><span>→</span>
          <div><b>{m.chain.kv}</b><small>KV</small></div>
        </div>
        <p className="small muted">
          Erscheinungsquote {fmtPct(m.chain.showRate)} · Anrufe pro KV {m.chain.callsPerKv !== null ? fmt1(m.chain.callsPerKv) : '–'}
        </p>
        {g.kv > 0 && (
          <p className="small">
            {m.chain.kvMissing === 0 ? 'KV-Ziel erreicht ✓'
              : m.chain.callsPerDayNeeded !== null ? `≈ ${m.chain.callsPerDayNeeded} Anrufe pro Tag nötig (noch ${m.chain.kvMissing} KV)`
              : `noch ${m.chain.kvMissing} KV · Bedarf berechenbar ab dem ersten KV`}
          </p>
        )}
        {pipe && pipe.termine7 > 0 && (
          <p className="small">
            7-Tage-Fenster: <b>{pipe.termine7} Termine</b>
            {pipe.expected !== null ? ` · bei ${fmtPct(pipe.rate)} Erscheinungsquote ≈ ${pipe.expected} KV` : ' · Quote ab 5 Terminen'}
          </p>
        )}
      </Section>
      )}

      {s.basics.length > 0 && (
      <Section title={`Basics${s.bonus > 0 ? ` (${fmtEur(s.bonus)} Prämie)` : ''}`}>
        <div className="chain num">
          <div><b>{m.basics.allDone}/{m.basics.counted}</b><small>{s.basics.length > 1 ? `alle ${s.basics.length}` : s.basics[0].label}</small></div>
          {s.basics.slice(0, 2).length > 1 && <div><b>{m.basics.perCheck[s.basics[0].id]}/{m.basics.counted}</b><small>{s.basics[0].label}</small></div>}
        </div>
        <p className="small muted">{s.basics.map((b) => `${b.label} ${m.basics.perCheck[b.id]}`).join(' · ')}. Gezählt werden erfasste Arbeitstage, freie Tage nicht.</p>
      </Section>
      )}

      <button type="button" className="btn" onClick={() => copy(monthShareText(month, days, s, today), 'Monat kopiert')}>Monat für Chat kopieren</button>
      <button type="button" className="btn" onClick={() => copy(coachText(month, days, s, today), 'Kopiert – jetzt im KI-Chat einfügen')}>Für KI-Coach kopieren</button>
    </div>
  );
}
