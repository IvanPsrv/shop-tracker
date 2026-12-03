import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Day, Settings } from '../lib/model';
import { type MonthStats, dayProv, tickets } from '../lib/calc';
import { fmtDayLong } from '../lib/dates';
import { daySource, reportGroups, reportText, sumsSource, visibleGroups } from '../lib/report';
import { copyText } from '../lib/clip';
import { haptic } from '../lib/haptics';
import { fmtEur } from '../components';

type Mode = 'tag' | 'monat';
/** Abgehakte Zeilen („übertragen“) – nur im Speicher, solange die App offen ist */
const TICKS = new Map<string, Set<string>>();

/**
 * Live-Report-Übertrag: alle heutigen Zahlen in der Reihenfolge des Live-Reports, mit Summe pro Kategorie.
 * Zeile antippen = „übertragen“ abhaken. Umschaltbar auf die Monatssummen zum Abgleich.
 */
export function ReportSheet({ k, d, s, m, onClose, toast, doc }: {
  k: string; d: Day; s: Settings; m: MonthStats; onClose: () => void; toast: (msg: string) => void;
  /** Haken „Datenbank-Doku“ (gleicher Basics-Haken wie auf „Heute“) */
  doc?: { on: boolean; toggle: () => void; bonus: number };
}) {
  const [mode, setMode] = useState<Mode>('tag');
  const [all, setAll] = useState(false);
  const key = `${k}|${mode}`;
  const [ticks, setTicks] = useState<Set<string>>(() => TICKS.get(key) ?? new Set());
  useEffect(() => { setTicks(TICKS.get(key) ?? new Set()); }, [key]);

  // Hintergrund sperren (nicht scrollbar, nicht antippbar, für Screenreader ausgeblendet); Escape schließt (Desktop)
  useEffect(() => {
    const root = document.getElementById('root');
    document.documentElement.classList.add('sheet-open');
    root?.setAttribute('inert', '');
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => {
      document.documentElement.classList.remove('sheet-open');
      root?.removeAttribute('inert');
      window.removeEventListener('keydown', esc);
    };
  }, [onClose]);

  const groups = reportGroups(mode === 'tag' ? daySource(d, s) : sumsSource(m.sums), s);
  const shown = visibleGroups(groups, all);
  const totals = mode === 'tag'
    ? { tickets: tickets(d, s), prov: dayProv(d, s), provEstimated: d.prov === null, anrufe: d.anrufe, termine: d.termine }
    : { tickets: m.sums.tickets, prov: m.prov, provEstimated: m.provEstimatedDays > 0, anrufe: m.sums.anrufe, termine: m.sums.termine };
  const title = `Live-Report ${mode === 'tag' ? fmtDayLong(k) : `Monat bis ${fmtDayLong(k)}`}`;

  const tick = (id: string) => {
    haptic();
    const next = new Set(ticks);
    if (next.has(id)) next.delete(id); else next.add(id);
    TICKS.set(key, next);
    setTicks(next);
  };
  const row = (id: string, label: string, n: number, cls: string) => (
    <button type="button" key={id} className={`rep-row ${cls}${ticks.has(id) ? ' ok' : ''}${n === 0 ? ' zero' : ''}`} onClick={() => tick(id)} aria-pressed={ticks.has(id)}>
      <span>{label}</span><b className="num">{n}</b>
    </button>
  );

  return createPortal(
    <div className="sheet" role="dialog" aria-modal="true" aria-label="Live-Report-Übertrag">
      <div className="sheet-in">
        <div className="sheet-head">
          <div>
            <b>Live-Report</b>
            <small>{mode === 'tag' ? fmtDayLong(k) : `Monat bis ${fmtDayLong(k)}`} · Zeile antippen = übertragen ✓</small>
          </div>
          <button type="button" className="btn small inv" onClick={onClose}>Fertig</button>
        </div>

        <div className="seg" role="group" aria-label="Zeitraum">
          <button type="button" className={mode === 'tag' ? 'on' : ''} aria-pressed={mode === 'tag'} onClick={() => setMode('tag')}>Heute</button>
          <button type="button" className={mode === 'monat' ? 'on' : ''} aria-pressed={mode === 'monat'} onClick={() => setMode('monat')}>Monat bis heute</button>
        </div>

        {shown.length === 0 ? (
          <p className="card center muted">{mode === 'tag' ? 'Heute noch keine Abschlüsse erfasst.' : 'In diesem Monat noch keine Abschlüsse.'}</p>
        ) : (
          <div className="rep">
            {shown.map((g) => (
              <div className="rep-group" key={g.id}>
                {row(g.id, g.label, g.total, 'head')}
                {g.lines.map((l) => row(`${g.id}/${l.id}`, l.label, l.n, l.note ? 'sub note' : 'sub'))}
              </div>
            ))}
          </div>
        )}

        <div className="rep-sum">
          <div><small>Tickets gesamt</small><b className="num">{totals.tickets}</b></div>
          <div><small>Provision{totals.provEstimated ? ' (geschätzt)' : ''}</small><b className="num">{fmtEur(Math.round(totals.prov))}</b></div>
        </div>
        {(totals.anrufe > 0 || totals.termine > 0) && <p className="small muted center">Anrufe {totals.anrufe} · Termine {totals.termine}</p>}

        <label className="rep-all">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Alle Zeilen zeigen (auch 0)
        </label>

        {doc && mode === 'tag' && (
          <DocToggle on={doc.on} onClick={doc.toggle} bonus={doc.bonus} due />
        )}

        <div className="row actions">
          <button type="button" className="btn" onClick={async () => toast((await copyText(reportText(title, groups, totals))) ? 'Live-Report-Zahlen kopiert' : 'Kopieren fehlgeschlagen')}>Kopieren</button>
          <button type="button" className="btn inv" onClick={onClose}>Fertig</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Großer Haken „Datenbank-Doku“ – nutzt den vorhandenen Basics-Haken (gleiche Speicherung wie bisher) */
export function DocToggle({ on, onClick, bonus, due }: { on: boolean; onClick: () => void; bonus: number; due?: boolean }) {
  return (
    <button type="button" className={`doc${on ? ' on' : due ? ' due' : ''}`} aria-pressed={on} onClick={onClick}>
      <span className="doc-box" aria-hidden="true">{on ? '✓' : ''}</span>
      <span className="doc-txt">
        <b>Datenbank-Doku {on ? 'erledigt' : 'eintragen'}</b>
        <small>{on ? 'Für heute abgehakt ✓' : bonus > 0 ? `Sichert deine ${fmtEur(bonus)} Prämie` : 'Pflicht für die Prämie'}</small>
      </span>
    </button>
  );
}
