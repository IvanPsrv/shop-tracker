import { type ReactNode, useMemo } from 'react';
import type { Store } from '../App';
import { CountUp, Ring } from '../fx';
import { dayResult, streak } from '../lib/gamify';
import { MONTHS, WD_SHORT, addDays, addMonths, dow, fmtMonth, fmtRange, parseKey } from '../lib/dates';
import { KV_ID, VVL_ID, goal, hasCat, liveDay } from '../lib/model';
import { FORECAST_MIN_DAYS, basicsGaps, bottleneck, kvPipeline, monthStats, tickets } from '../lib/calc';
import { AMPEL_TEXT, ampelGoal, ampelProv, provAmpelText } from '../lib/status';
import { copyText } from '../lib/clip';
import { coachText, monthShareText } from '../lib/share';
import { Bar, MonthNav, Section, fmt1, fmtEur, fmtH, fmtPct } from '../components';

export function Overview({ store, month, setMonth, openDay }: { store: Store; month: string; setMonth: (m: string) => void; openDay: (k: string) => void }) {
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
  const provDone = hasProvGoal && m.prov >= Math.max(g.provMax, g.provMin);
  const ticketRow = m.goals.find((x) => x.key === 'tickets');
  const bn = m.isCurrent ? bottleneck(m) : null;
  const provA = ampelProv(m, s);
  const gaps = basicsGaps(month, days, s, today);
  const payMonth = MONTHS[parseKey(`${addMonths(month, 1)}-01`).m - 1];
  const dShort = (k: string) => { const p = parseKey(k); return `${WD_SHORT[dow(k)]} ${String(p.d).padStart(2, '0')}.${String(p.m).padStart(2, '0')}.`; };
  const st = useMemo(() => streak(days, store.ctx, today), [days, store.ctx, today]);
  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const k = addDays(today, i - 6);
    const sk = store.settingsFor(store.period(k));
    const d = liveDay(days[k]);
    return { k, n: d && !d.frei ? tickets(d, sk) : 0, res: dayResult(k, days, sk) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [days, today, store.ctx]);
  const weekMax = Math.max(1, ...week.map((w) => w.n));
  const copy = async (text: string, ok: string) => store.toast((await copyText(text)) ? ok : 'Kopieren fehlgeschlagen');

  // Kacheln fürs Bento-Raster; bei ungerader Anzahl wird die letzte breit
  const smallTiles: { cls: string; body: ReactNode }[] = [];
  if (ticketRow) smallTiles.push({ cls: 'tile', body: <>
    <Ring value={ticketRow.ist} max={ticketRow.ziel} soll={ticketRow.soll} size={64} stroke={7} tone={ticketRow.ist >= ticketRow.ziel ? 'good' : ticketRow.behind ? 'warn' : 'plain'}>
      <span className="num ring-sm">{Math.round((ticketRow.ist / ticketRow.ziel) * 100)}%</span>
    </Ring>
    <div><b className="num tile-big">{ticketRow.ist}<small>/{ticketRow.ziel}</small></b><small>Tickets</small></div>
  </> });
  smallTiles.push({ cls: `tile${st.current > 0 ? ' flame' : ''}`, body: <>
    <span className="tile-icon" aria-hidden="true">🔥</span>
    <div><b className="num tile-big">{st.current}</b><small>{st.current === 1 ? 'Tag' : 'Tage'} Serie · Rekord {st.best}</small></div>
  </> });
  if (push) smallTiles.push({ cls: `tile${push.unlocked ? ' won' : ''}`, body: <>
    <span className="tile-icon" aria-hidden="true">{push.unlocked ? '🚀' : '🔒'}</span>
    <div>
      <b className="num tile-big">{push.unlocked ? `+${fmtEur(Math.round(push.bonus))}` : `${push.gates.filter((x) => !x.done).length} offen`}</b>
      <small>PUSH {push.unlocked ? 'aktiv' : 'gesperrt'}</small>
    </div>
  </> });
  if (m.hours.provPerHour !== null) smallTiles.push({ cls: 'tile', body: <>
    <span className="tile-icon" aria-hidden="true">⏱</span>
    <div><b className="num tile-big">{fmtEur(Math.round(m.hours.provPerHour))}</b><small>pro Stunde</small></div>
  </> });

  return (
    <div className="stack">
      <MonthNav label={fmtMonth(month)} sub={fmtRange(month, s.periodStart)} onPrev={() => setMonth(addMonths(month, -1))} onNext={() => setMonth(addMonths(month, 1))} />

      <section className={`card herocard${m.provBehind ? ' behind' : provDone ? ' won' : ''}`}>
        <div className="hero-row">
          <div>
            <div className="muted small0">Provision brutto · Auszahlung im {payMonth}</div>
            {provA && m.isCurrent && <span className={`kpi-state a-${provA}`}>{provAmpelText(provA, s)}</span>}
            <div className={`hero num${m.provBehind ? ' red' : ''}`}><CountUp value={m.prov} format={(n) => fmtEur(Math.round(n))} /></div>
          </div>
          {hasProvGoal && (
            <Ring value={m.prov} max={Math.max(g.provMax, g.provMin)} soll={g.provMin > 0 ? m.provSoll : undefined} size={84} stroke={9} tone={provDone ? 'good' : m.provBehind ? 'warn' : 'plain'}>
              <span className="num ring-mid">{Math.round((m.prov / Math.max(g.provMax, g.provMin)) * 100)}%</span>
            </Ring>
          )}
        </div>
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

      <div className="bento">
        {smallTiles.map((t, i) => <div key={i} className={`${t.cls}${i === smallTiles.length - 1 && smallTiles.length % 2 ? ' span2' : ''}`}>{t.body}</div>)}
        {m.isCurrent && (
          <div className="tile span2 week">
            <div className="week-bars">
              {week.map((w) => (
                <div key={w.k} className={`wb ${w.res}${w.k === today ? ' now' : ''}`}>
                  <span className="wb-n num">{w.n || ''}</span>
                  <i style={{ height: `${Math.max(4, (w.n / weekMax) * 100)}%` }} />
                  <small>{WD_SHORT[dow(w.k)]}</small>
                </div>
              ))}
            </div>
            <small className="muted">Letzte 7 Tage · grün = Tagesziel erreicht</small>
          </div>
        )}
      </div>

      <Section title="Ziele">
        {m.goals.length === 0 && <p className="small muted">Noch keine Ziele hinterlegt. Unter „Mehr → Ziele & Provision“ eintragen.</p>}
        {m.goals.map((r) => { const a = m.isCurrent ? ampelGoal(r) : r.ist >= r.ziel ? 'green' : m.plan.elapsed > 0 ? 'red' : undefined; return (
          <div className="goal" key={r.key}>
            <div className="goal-head">
              <span className="goal-label">{r.label}{bn?.row.key === r.key && <span className="badge">Engpass</span>}</span>
              <span className={`num goal-val${a ? ` a-${a}` : ''}`} title={a ? AMPEL_TEXT[a] : undefined}>{r.ist}<small>/{r.ziel}</small></span>
            </div>
            <Bar value={r.ist} max={Math.max(r.ziel, r.ist)} soll={r.soll} tone={a} />
            <div className={`small${a === 'red' ? ' red' : a === 'yellow' ? ' warn' : ' muted'}`}>
              {r.rest > 0 ? `noch ${r.rest}${r.perDay !== null ? ` · ${fmt1(r.perDay)} pro Tag` : ''}` : 'erreicht ✓'}
              {r.behind && ` · Soll ${fmt1(r.soll)}`}
              {r.forecast !== null && r.rest > 0 && (r.forecast < r.ziel
                ? <b className="red"> · Prognose ≈ {Math.round(r.forecast)} von {r.ziel} ⚠</b>
                : ` · Prognose ≈ ${Math.round(r.forecast)} ✓`)}
            </div>
          </div>
        ); })}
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
      <Section title="VVL mit Option" right={<span className={`num strong${m.vvlPlusBehind ? ' red' : ''}`}>{fmtPct(m.vvlPlusQuote)}</span>}>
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
        {gaps.length === 0 ? (
          m.basics.counted > 0 && <p className="small good">Prämie: bisher alle Arbeitstage komplett ✓</p>
        ) : (
          <>
            <p className="small red"><b>Prämie in Gefahr: {gaps.length} {gaps.length === 1 ? 'Arbeitstag' : 'Arbeitstage'} offen.</b> Antippen zum Nachtragen – oder als frei markieren, wenn du nicht im Shop warst.</p>
            <div className="chips">
              {gaps.slice(-8).map((x) => (
                <button type="button" key={x.k} className="chip warn" onClick={() => openDay(x.k)}>
                  {dShort(x.k)} · {x.unrecorded ? 'nicht erfasst' : x.missing.length === s.basics.length ? 'Basics offen' : x.missing.join(', ')}
                </button>
              ))}
            </div>
          </>
        )}
      </Section>
      )}

      <button type="button" className="btn" onClick={() => copy(monthShareText(month, days, s, today), 'Monat kopiert')}>Monat für Chat kopieren</button>
      <button type="button" className="btn" onClick={() => copy(coachText(month, days, s, today), 'Kopiert – jetzt im KI-Chat einfügen')}>Für KI-Coach kopieren</button>
    </div>
  );
}
