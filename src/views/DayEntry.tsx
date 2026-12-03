import { useEffect, useRef, useState } from 'react';
import type { Store } from '../App';
import { ACTIVITY_LABELS, type Category, type Day, KV_ID, NOTE_MAX, VVL_ID, catCount, count, dayHours, emptyDay, findCat, hasCat, liveDay } from '../lib/model';
import { WD_SHORT, addDays, dow, fmtDate, holidayName, isWorkday } from '../lib/dates';
import { type DayTarget, checkCount, dayProv, dayTargets, estimateProv, tickets } from '../lib/calc';
import { copyText } from '../lib/clip';
import { dayShareText } from '../lib/share';
import { Counter, NumField, TimeField, fmtEur, fmtH } from '../components';

const SAVE_DELAY = 700;
const hhmm = (t: number) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const provToText = (p: number | null) => (p != null ? String(p).replace('.', ',') : '');

export function DayEntry({ store, date, setDate }: { store: Store; date: string; setDate: (k: string) => void }) {
  const { days, today } = store;
  const s = store.settingsFor(store.period(date));
  const stored = liveDay(days[date]);
  const [draft, setDraftState] = useState<Day>(() => stored ?? emptyDay());
  const draftRef = useRef(draft);
  const setDraft = (d: Day) => { draftRef.current = d; setDraftState(d); };
  const [status, setStatus] = useState<string>(stored?.ts ? `gespeichert ${hhmm(stored.ts)}` : '');
  const [provText, setProvText] = useState(provToText(stored?.prov ?? null));
  const [confirmDel, setConfirmDel] = useState(false);
  const timer = useRef<number | null>(null);
  const pending = useRef<{ k: string; d: Day } | null>(null);
  const saveRef = useRef(store.saveDay); saveRef.current = store.saveDay;

  const flush = () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const p = pending.current;
    pending.current = null;
    if (p) {
      saveRef.current(p.k, p.d).then(
        () => setStatus(`gespeichert ${hhmm(Date.now())}`),
        () => setStatus('Fehler beim Speichern!'),
      );
    }
  };

  // Tag wechseln: offene Änderung sofort speichern, dann laden
  useEffect(() => {
    const st = liveDay(days[date]);
    setDraft(st ?? emptyDay());
    setProvText(provToText(st?.prov ?? null));
    setStatus(st?.ts ? `gespeichert ${hhmm(st.ts)}` : '');
    setConfirmDel(false);
    return flush;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  // Externe Änderung (Import, Rückgängig) übernehmen, wenn nichts offen ist
  useEffect(() => {
    const st = liveDay(days[date]);
    if (pending.current) return;
    if (st && st.ts > draft.ts) {
      setDraft(st);
      setProvText(provToText(st.prov));
      setStatus(`gespeichert ${hhmm(st.ts)}`);
    } else if (!st && draft.ts > 0) {
      setDraft(emptyDay()); setProvText('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days]);

  // Beim Schließen/Wegwechseln der App sofort speichern
  useEffect(() => {
    const h = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', h);
    window.addEventListener('pagehide', flush);
    return () => { document.removeEventListener('visibilitychange', h); window.removeEventListener('pagehide', flush); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (patch: Partial<Day>) => {
    // Synchron festhalten, damit ein gleichzeitiges Neuladen der Tage die Eingabe nicht überschreibt
    const next = { ...draftRef.current, ...patch, ts: Date.now() };
    draftRef.current = next;
    pending.current = { k: date, d: next };
    setDraft(next);
    setStatus('…');
    if (timer.current) clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, SAVE_DELAY);
  };

  const onProv = (v: string) => {
    const clean = v.replace(/[^\d,.]/g, '');
    setProvText(clean);
    const n = Number(clean.replace(',', '.'));
    update({ prov: clean === '' || !Number.isFinite(n) ? null : Math.max(0, n) });
  };

  const holiday = holidayName(date, s.state);
  const est = estimateProv(draft, s);
  const exists = !!stored || !!pending.current;
  const targets = draft.frei ? null : dayTargets(date, days, s);
  const actual = (k: DayTarget['key']) => (k === 'prov' ? dayProv(draft, s) : k === 'tickets' ? tickets(draft, s) : (() => { const c = findCat(s, k); return c ? catCount(draft, c) : count(draft, k); })());
  const hrs = dayHours(draft);
  const std = !!(s.hours.start && s.hours.end);
  // Beim ersten Eintragen einer Uhrzeit die Standard-Pause übernehmen
  const setTime = (p: Partial<Day>) => { const c = draftRef.current; update(!c.start && !c.end && !c.pause && s.hours.pause ? { ...p, pause: s.hours.pause } : p); };
  const setCnt = (id: string, v: number) => update({ cnt: { ...draftRef.current.cnt, [id]: v } });
  const catSub = (c: Category) => (!c.ticket ? '(kein Ticket)' : c.id === KV_ID ? '(Rückruf)' : undefined);
  const catCounter = (c: Category) => <Counter key={c.id} label={c.label} sub={catSub(c)} value={count(draft, c.id)} onChange={(v) => setCnt(c.id, v)} />;
  // Kategorien ohne Tarife nebeneinander, Kategorien mit Tarifen als eigener Block
  const groups: (Category[] | Category)[] = [];
  for (const c of s.cats) {
    if (c.tariffs?.length) groups.push(c);
    else if (Array.isArray(groups[groups.length - 1])) (groups[groups.length - 1] as Category[]).push(c);
    else groups.push([c]);
  }
  const activities = (['anrufe', 'termine', 'vvlplus'] as const).filter((k) => k !== 'vvlplus' || hasCat(s, VVL_ID));

  return (
    <div className="stack">
      <div className="nav datenav">
        <button type="button" className="navbtn" onClick={() => setDate(addDays(date, -1))} aria-label="Vortag">‹</button>
        <label className="nav-label datelabel">
          <span className="num">{WD_SHORT[dow(date)]} {fmtDate(date)}</span>
          <small>{date === today ? 'heute' : holiday ?? (!isWorkday(date, s.sat, s.state) ? 'kein Arbeitstag' : ' ')}</small>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Datum wählen" />
        </label>
        <button type="button" className="navbtn" onClick={() => setDate(addDays(date, 1))} aria-label="Folgetag">›</button>
      </div>
      <div className="row between">
        <span className="status" aria-live="polite">{status}</span>
        {date !== today && <button type="button" className="btn small" onClick={() => setDate(today)}>Heute</button>}
        <button type="button" className={`btn small${draft.frei ? ' inv' : ''}`} onClick={() => update({ frei: !draft.frei })} aria-pressed={draft.frei}>
          Freier Tag
        </button>
      </div>

      {targets && (
        <section className="card" aria-label="Tagesziel">
          <div className="card-head"><h2>Tagesziel</h2><small className="muted">damit du im Soll bleibst</small></div>
          <div className="targets">
            {targets.map((t) => {
              const v = actual(t.key);
              const done = v >= t.target;
              return (
                <div key={t.key} className={`tchip${done ? ' done' : ''}`}>
                  <span className="num">{Math.round(v)}<small>/{t.target}{t.key === 'prov' ? ' €' : ''}</small></span>
                  <small>{done ? '✓ ' : ''}{t.label}</small>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {draft.frei ? (
        <div className="card center">
          <p className="big">Frei</p>
          <p className="muted">Zählt nicht als Arbeitstag und nicht bei den Basics.</p>
          <button type="button" className="btn" onClick={() => update({ frei: false })}>Doch gearbeitet</button>
        </div>
      ) : (
        <>
          <section className="card">
            <div className="card-head"><h2>Tickets</h2><span className="num strong">{tickets(draft, s)}</span></div>
            {groups.map((g, i) => Array.isArray(g) ? (
              <div className="grid2" key={i}>{g.map(catCounter)}</div>
            ) : (
              <div className="catgroup" key={g.id}>
                <div className="catgroup-head"><span>{g.label}{catSub(g) && <small className="muted"> {catSub(g)}</small>}</span><span className="num">{catCount(draft, g)}</span></div>
                <div className="grid2">
                  {g.tariffs!.map((t) => (
                    <Counter key={t.id} label={t.label} value={count(draft, t.id)} onChange={(v) => setCnt(t.id, v)} />
                  ))}
                  {count(draft, g.id) > 0 && <Counter label="ohne Tarif" value={count(draft, g.id)} onChange={(v) => setCnt(g.id, v)} />}
                </div>
              </div>
            ))}
          </section>
          <section className="card">
            <div className="card-head"><h2>Aktivität</h2><small className="muted">zählt nicht als Ticket</small></div>
            <div className="grid2">
              {activities.map((k) => (
                <Counter key={k} label={ACTIVITY_LABELS[k]} value={draft[k]} onChange={(v) => update({ [k]: v })} />
              ))}
            </div>
          </section>
          <section className="card">
            <div className="card-head">
              <h2>Arbeitszeit</h2>
              <span className="num strong">{hrs > 0 ? fmtH(hrs) : '–'}</span>
            </div>
            <div className="grid3">
              <TimeField label="Von" value={draft.start} onChange={(v) => setTime({ start: v })} />
              <TimeField label="Bis" value={draft.end} onChange={(v) => setTime({ end: v })} />
              <NumField key={`pause-${date}`} label="Pause min" int value={draft.pause} onChange={(n) => update({ pause: Math.min(600, n) })} />
            </div>
            {!draft.start && !draft.end && std && (
              <button type="button" className="btn small top" onClick={() => update({ start: s.hours.start, end: s.hours.end, pause: s.hours.pause })}>
                Standardschicht {s.hours.start}–{s.hours.end} eintragen
              </button>
            )}
            {hrs > 0 && (
              <p className="small muted">
                {fmtEur(Math.round(dayProv(draft, s) / hrs))} pro Stunde · {(tickets(draft, s) / hrs).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Tickets pro Stunde
              </p>
            )}
            {draft.start && draft.end && hrs === 0 && <p className="small red">„Bis“ muss nach „Von“ liegen (abzüglich Pause).</p>}
          </section>
          <section className="card">
            <label className="field">
              <span>Provision laut Live-Report (€)</span>
              <input type="text" inputMode="decimal" className="num" value={provText} placeholder={`leer = Schätzung ${fmtEur(est)}`} onChange={(e) => onProv(e.target.value)} />
            </label>
            <p className="muted small">{draft.prov === null ? `Schätzung: ${fmtEur(est)}` : `Report: ${fmtEur(draft.prov)} · Schätzung wäre ${fmtEur(est)}`}</p>
          </section>
          {s.basics.length > 0 && (
            <section className="card">
              <div className="card-head"><h2>Basics</h2><span className="num strong">{checkCount(draft, s)}/{s.basics.length}</span></div>
              <div className="toggles">
                {s.basics.map((b) => {
                  const on = !!draft.checks[b.id];
                  return (
                    <button type="button" key={b.id} className={`toggle${on ? ' on' : ''}`} aria-pressed={on} onClick={() => update({ checks: { ...draftRef.current.checks, [b.id]: !draftRef.current.checks[b.id] } })}>
                      <span className="tick">{on ? '✓' : ''}</span>{b.label}
                    </button>
                  );
                })}
              </div>
            </section>
          )}
          <section className="card">
            <h2>Energie</h2>
            <div className="energy">
              {[1, 2, 3, 4, 5].map((n) => (
                <button type="button" key={n} className={`ebtn num${draft.energy === n ? ' on' : ''}`} aria-pressed={draft.energy === n} onClick={() => update({ energy: draft.energy === n ? 0 : n })}>{n}</button>
              ))}
            </div>
          </section>
        </>
      )}

      <section className="card">
        <label className="field">
          <span>Notiz <small className="muted">{draft.note.length}/{NOTE_MAX}</small></span>
          <textarea rows={3} maxLength={NOTE_MAX} value={draft.note} onChange={(e) => update({ note: e.target.value.slice(0, NOTE_MAX) })} />
        </label>
        <p className="muted small">Keine Kundendaten eintragen: keine Namen, Telefonnummern, Kundennummern oder Adressen.</p>
      </section>

      <div className="stack">
        <button type="button" className="btn" onClick={async () => {
          flush();
          const merged = { ...days, [date]: { ...draft } };
          store.toast((await copyText(dayShareText(date, merged, s, today))) ? 'Tagesstand kopiert' : 'Kopieren fehlgeschlagen');
        }}>Tagesstand für Chat kopieren</button>
        {exists && (confirmDel ? (
          <div className="confirm">
            <span>Tag {fmtDate(date)} wirklich löschen?</span>
            <div className="row">
              <button type="button" className="btn danger" onClick={async () => {
                if (timer.current) clearTimeout(timer.current);
                pending.current = null;
                await store.deleteDay(date);
                setDraft(emptyDay()); setProvText(''); setStatus('gelöscht'); setConfirmDel(false);
              }}>Ja, löschen</button>
              <button type="button" className="btn" onClick={() => setConfirmDel(false)}>Abbrechen</button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn ghost" onClick={() => setConfirmDel(true)}>Tag löschen</button>
        ))}
      </div>
    </div>
  );
}
