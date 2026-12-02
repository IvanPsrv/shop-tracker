import type { Store } from '../App';
import { addMonths, fmtMonth } from '../lib/dates';
import { FORECAST_MIN_DAYS, kvPipeline, monthStats } from '../lib/calc';
import { CHECK_KEYS, CHECK_LABELS } from '../lib/model';
import { copyText } from '../lib/clip';
import { coachText, monthShareText } from '../lib/share';
import { Bar, MonthNav, Section, fmt1, fmtEur, fmtPct } from '../components';

export function Overview({ store, month, setMonth }: { store: Store; month: string; setMonth: (m: string) => void }) {
  const { days, today } = store;
  const s = store.settingsFor(month);
  const m = monthStats(month, days, s, today);
  const g = s.goals;
  const p = m.plan;
  const hasProvGoal = g.provMin > 0 || g.provMax > 0;
  const marks: { at: number; label: string }[] = [];
  if (g.provMin > 0) marks.push({ at: g.provMin, label: `Min ${g.provMin}` });
  if (g.provMax > 0) marks.push({ at: g.provMax, label: `Ziel ${g.provMax}` });
  const pipe = m.isCurrent ? kvPipeline(days, today) : null;
  const fc = m.provForecast;
  const copy = async (text: string, ok: string) => store.toast((await copyText(text)) ? ok : 'Kopieren fehlgeschlagen');

  return (
    <div className="stack">
      <MonthNav label={fmtMonth(month)} onPrev={() => setMonth(addMonths(month, -1))} onNext={() => setMonth(addMonths(month, 1))} />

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

      <Section title="VVL mit Zusatz" right={<span className={`num strong${m.vvlPlusBehind ? ' red' : ''}`}>{fmtPct(m.vvlPlusQuote)}</span>}>
        <Bar value={m.sums.vvlplus} max={Math.max(m.sums.vvl, 1)} soll={m.vvlPlusTarget !== null ? m.sums.vvl * m.vvlPlusTarget : undefined} behind={m.vvlPlusBehind} />
        <p className={`small${m.vvlPlusBehind ? ' red' : ' muted'}`}>
          {m.sums.vvlplus} von {m.sums.vvl} VVL
          {m.vvlPlusTarget !== null && ` · Ziel ${s.vvlPlus} % (${Math.ceil(m.sums.vvl * m.vvlPlusTarget)})`}
        </p>
      </Section>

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

      <Section title={`Basics${s.bonus > 0 ? ` (${fmtEur(s.bonus)} Prämie)` : ''}`}>
        <div className="chain num">
          <div><b>{m.basics.allFive}/{m.basics.counted}</b><small>alle 5</small></div>
          <div><b>{m.basics.doku}/{m.basics.counted}</b><small>Doku</small></div>
        </div>
        <p className="small muted">{CHECK_KEYS.map((c) => `${CHECK_LABELS[c]} ${m.basics.perCheck[c]}`).join(' · ')}. Gezählt werden erfasste Arbeitstage, freie Tage nicht.</p>
      </Section>

      <button type="button" className="btn" onClick={() => copy(monthShareText(month, days, s, today), 'Monat kopiert')}>Monat für Chat kopieren</button>
      <button type="button" className="btn" onClick={() => copy(coachText(month, days, s, today), 'Kopiert – jetzt im KI-Chat einfügen')}>Für KI-Coach kopieren</button>
    </div>
  );
}
