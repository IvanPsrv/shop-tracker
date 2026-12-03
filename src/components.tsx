import { type ReactNode, useEffect, useState } from 'react';

export function Bar({ value, max, soll, behind, done, tone, marks = [] }: { value: number; max: number; soll?: number; behind?: boolean; done?: boolean; tone?: 'green' | 'yellow' | 'red'; marks?: { at: number; label: string }[] }) {
  const p = (x: number) => `${Math.max(0, Math.min(100, max > 0 ? (x / max) * 100 : 0))}%`;
  return (
    <div className="bar" role="img" aria-label={`${Math.round(value)} von ${max}`}>
      <div className={`bar-fill${tone ? ` a-${tone}` : behind ? ' behind' : done ? ' done' : ''}`} style={{ width: p(value) }} />
      {marks.map((m) => (
        <div key={m.label} className="bar-mark" style={{ left: p(m.at) }}><span>{m.label}</span></div>
      ))}
      {soll !== undefined && soll > 0 && <div className="bar-soll" style={{ left: p(soll) }} title="Soll" />}
    </div>
  );
}

export function Counter({ label, value, onChange, sub }: { label: string; value: number; onChange: (v: number) => void; sub?: string }) {
  return (
    <div className="counter">
      <div className="counter-label">{label}{sub && <small> {sub}</small>}</div>
      <div className="counter-row">
        <button type="button" className="cbtn" aria-label={`${label} minus`} onClick={() => onChange(Math.max(0, value - 1))}>−</button>
        <input
          className="cval num"
          type="number"
          inputMode="numeric"
          min={0}
          value={value}
          aria-label={label}
          onFocus={(e) => e.target.select()}
          onChange={(e) => onChange(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
        />
        <button type="button" className="cbtn" aria-label={`${label} plus`} onClick={() => onChange(value + 1)}>+</button>
      </div>
    </div>
  );
}

/** "12,5" → 12.5 · "" → 0 · ungültig → null */
export const parseNum = (t: string): number | null => {
  if (t.trim() === '') return 0;
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const numText = (n: number) => (n ? String(n).replace('.', ',') : '');

/** Zahlenfeld mit deutschem Komma (type=text, damit iOS das Komma nicht verwirft). */
export function NumField({ label, value, onChange, int = false }: { label: string; value: number; onChange: (n: number) => void; int?: boolean }) {
  const [text, setText] = useState(numText(value));
  useEffect(() => { setText((t) => (parseNum(t) === value ? t : numText(value))); }, [value]);
  return (
    <label className="field inline">
      <span>{label}</span>
      <input type="text" inputMode={int ? 'numeric' : 'decimal'} className="num" value={text} placeholder="0" aria-label={label}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const t = e.target.value.replace(/[^\d,.]/g, '');
          setText(t);
          const n = parseNum(t);
          if (n !== null) onChange(int ? Math.round(n) : n);
        }} />
    </label>
  );
}

export const Switch = ({ label, on, set }: { label: string; on: boolean; set: (b: boolean) => void }) => (
  <button type="button" className={`toggle${on ? ' on' : ''}`} aria-pressed={on} onClick={() => set(!on)}>
    <span className="tick">{on ? '✓' : ''}</span><span>{label}</span>
  </button>
);

export const Section = ({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) => (
  <section className="card">
    <div className="card-head"><h2>{title}</h2>{right}</div>
    {children}
  </section>
);

export const MonthNav = ({ label, sub, onPrev, onNext }: { label: string; sub?: string; onPrev: () => void; onNext: () => void }) => (
  <div className="nav">
    <button type="button" className="navbtn" onClick={onPrev} aria-label="Vorheriger Monat">‹</button>
    <div className="nav-label">{label}{sub && <small className="nav-sub">{sub}</small>}</div>
    <button type="button" className="navbtn" onClick={onNext} aria-label="Nächster Monat">›</button>
  </div>
);

export const InstallHint = () => (
  <div className="banner light">
    <span>Erst installieren: Teilen-Symbol → „Zum Home-Bildschirm“, dann nur über das Symbol öffnen. Einträge im Safari-Tab landen nicht in der App.</span>
  </div>
);

export const fmtEur = (n: number) => `${new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 }).format(n)} €`;
export const fmtPct = (x: number | null) => (x === null ? '–' : `${Math.round(x * 100)} %`);
export const fmt1 = (n: number) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(n);

/** Uhrzeit (iOS: native Auswahl) */
export const TimeField = ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => (
  <label className="field inline">
    <span>{label}</span>
    <input type="time" className="num time" value={value} step={300} aria-label={label} onChange={(e) => onChange(e.target.value)} />
  </label>
);
export const fmtH = (n: number) => `${new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 }).format(n)} h`;
