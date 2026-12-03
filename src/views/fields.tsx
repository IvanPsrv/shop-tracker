import { type ReactNode, useEffect, useState } from 'react';
import { type Basic, type Category, type Goals, KV_ID, LABEL_MAX, MAX_BASICS, MAX_CATS, MAX_TARIFFS, type Rates, type Settings, type Tariff, VVL_ID, goal, makeId, pushKey } from '../lib/model';
import { STATES, type StateCode, isStateCode } from '../lib/dates';
import { NumField, Switch } from '../components';

export const GoalFields = ({ goals, cats, onChange }: { goals: Goals; cats: Category[]; onChange: (g: Goals) => void }) => {
  const fields: [string, string][] = [
    ['provMin', 'Provision Minimum €'], ['provMax', 'Provision Ziel €'], ['tickets', 'Tickets gesamt'],
    ...cats.map((c): [string, string] => [c.id, c.id === KV_ID ? `${c.label} (Rückruf)` : c.label]),
  ];
  return (
    <div className="grid2">
      {fields.map(([k, l]) => <NumField key={k} label={l} int value={goal(goals, k)} onChange={(n) => onChange({ ...goals, [k]: n })} />)}
    </div>
  );
};

export const RateFields = ({ rates, cats, onChange }: { rates: Rates; cats: Category[]; onChange: (r: Rates) => void }) => (
  <div className="grid2">
    {cats.map((c) => <NumField key={c.id} label={`${c.label} €`} value={rates[c.id] ?? 0} onChange={(n) => onChange({ ...rates, [c.id]: n })} />)}
  </div>
);

/** PUSH-Satz pro Abschluss (0 = kein PUSH für diese Kategorie) */
export const PushFields = ({ rates, cats, onChange }: { rates: Rates; cats: Category[]; onChange: (r: Rates) => void }) => (
  <div className="grid2">
    {cats.map((c) => <NumField key={c.id} label={`${c.label} PUSH €`} value={rates[pushKey(c.id)] ?? 0} onChange={(n) => onChange({ ...rates, [pushKey(c.id)]: n })} />)}
  </div>
);

const PERIOD_OPTS = Array.from({ length: 28 }, (_, i) => i + 1);

export const RuleFields = ({ s, onChange }: { s: Settings; onChange: (p: Partial<Settings>) => void }) => (
  <>
    <div className="grid2">
      {s.cats.some((c) => c.id === VVL_ID) && <NumField label="VVL mit Option: Ziel in %" int value={s.vvlPlus} onChange={(n) => onChange({ vvlPlus: Math.min(100, n) })} />}
      <NumField label="Basics-Prämie €" value={s.bonus} onChange={(n) => onChange({ bonus: n })} />
      <NumField label="Freie Tage pro Woche" int value={s.free} onChange={(n) => onChange({ free: Math.min(6, n) })} />
    </div>
    <div className="grid2 top">
      <label className="field inline">
        <span>Bundesland (Feiertage)</span>
        <select value={s.state} onChange={(e) => isStateCode(e.target.value) && onChange({ state: e.target.value as StateCode })}>
          {Object.entries(STATES).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select>
      </label>
      <label className="field inline">
        <span>Abrechnungszeitraum</span>
        <select value={s.periodStart} onChange={(e) => onChange({ periodStart: Number(e.target.value) })}>
          {PERIOD_OPTS.map((n) => <option key={n} value={n}>{n === 1 ? 'Kalendermonat' : `${n}. bis ${n - 1}.`}</option>)}
        </select>
      </label>
    </div>
    <label className="field inline top">
      <span>PUSH-Satz gilt für</span>
      <select value={s.pushMode} onChange={(e) => onChange({ pushMode: e.target.value === 'all' ? 'all' : 'above' })}>
        <option value="above">nur Abschlüsse über dem Ziel</option>
        <option value="all">alle Abschlüsse der Kategorie</option>
      </select>
    </label>
    <div className="toggles">
      <Switch label="Samstag ist Arbeitstag" on={s.sat} set={(b) => onChange({ sat: b })} />
    </div>
    <p className="small muted">
      PUSH wird erst gezählt, wenn alle Kategorie-Ziele des Monats erreicht sind.
      Gesetzliche Feiertage in {STATES[s.state]} werden automatisch abgezogen. Nur regional geltende Feiertage bitte als freien Tag markieren.
      In angebrochenen Wochen am Rand des Zeitraums zählt das Frei-Kontingent anteilig.
      {s.periodStart > 1 && ` Ein Monat läuft vom ${s.periodStart}. bis zum ${s.periodStart - 1}. des Folgemonats und heißt nach dem Monat, in dem er endet.`}
    </p>
  </>
);

/** Namensfeld: speichert erst, wenn der Name nicht leer ist. */
function LabelInput({ value, onCommit, label }: { value: string; onCommit: (v: string) => void; label: string }) {
  const [text, setText] = useState(value);
  useEffect(() => setText((t) => (t.trim() === value ? t : value)), [value]);
  return (
    <input type="text" className="li-input" value={text} maxLength={LABEL_MAX} aria-label={label}
      onChange={(e) => { setText(e.target.value); if (e.target.value.trim()) onCommit(e.target.value.trim()); }}
      onBlur={() => { if (!text.trim()) setText(value); }} />
  );
}

interface Item { id: string; label: string }

/** Liste mit Umbenennen, Sortieren, Löschen (mit Rückfrage) und Hinzufügen. */
function ListEditor<T extends Item>({ items, onChange, max, min, prefix, taken, extra, note, placeholder }: {
  items: T[]; onChange: (items: T[]) => void; max: number; min: number; prefix: 'c' | 'b' | 't'; taken: string[];
  extra?: (it: T, set: (patch: Partial<T>) => void) => ReactNode; note?: (it: T) => string | undefined;
  placeholder: string;
}) {
  const [name, setName] = useState('');
  const [confirm, setConfirm] = useState<string | null>(null);
  const set = (i: number, patch: Partial<T>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: number) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  const add = () => {
    const label = name.trim().slice(0, LABEL_MAX);
    if (!label || items.length >= max) return;
    const id = makeId(prefix, label, [...taken, ...items.map((x) => x.id)]);
    onChange([...items, { id, label, ...(prefix === 'c' ? { ticket: true } : {}) } as unknown as T]);
    setName('');
  };
  return (
    <div className="stack">
      {items.map((it, i) => (
        <div key={it.id} className="li">
          <div className="li-row">
            <LabelInput value={it.label} label={`Name ${it.label}`} onCommit={(v) => set(i, { label: v } as Partial<T>)} />
            <button type="button" className="ibtn" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`${it.label} nach oben`}>↑</button>
            <button type="button" className="ibtn" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label={`${it.label} nach unten`}>↓</button>
            <button type="button" className="ibtn" disabled={items.length <= min} onClick={() => setConfirm(it.id)} aria-label={`${it.label} löschen`}>✕</button>
          </div>
          {extra && extra(it, (p) => set(i, p))}
          {note?.(it) && <small className="muted">{note(it)}</small>}
          {confirm === it.id && (
            <div className="confirm">
              <span>„{it.label}“ entfernen? Bereits erfasste Zahlen bleiben gespeichert und sind wieder da, wenn du die Zeile mit gleichem Namen neu anlegst.</span>
              <div className="row">
                <button type="button" className="btn danger" onClick={() => { onChange(items.filter((x) => x.id !== it.id)); setConfirm(null); }}>Entfernen</button>
                <button type="button" className="btn" onClick={() => setConfirm(null)}>Abbrechen</button>
              </div>
            </div>
          )}
        </div>
      ))}
      {items.length < max ? (
        <div className="li-row">
          <input type="text" className="li-input" value={name} maxLength={LABEL_MAX} placeholder={placeholder} aria-label={placeholder}
            onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} />
          <button type="button" className="btn small" disabled={!name.trim()} onClick={add}>Hinzufügen</button>
        </div>
      ) : <p className="small muted">Maximal {max} Einträge.</p>}
    </div>
  );
}

function TariffBlock({ c, taken, set }: { c: Category; taken: string[]; set: (p: Partial<Category>) => void }) {
  const [open, setOpen] = useState(false);
  const n = c.tariffs?.length ?? 0;
  return (
    <div className="tariffs">
      <button type="button" className="btn small ghost" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? '▾' : '▸'} Tarife{n ? ` (${n})` : ''}
      </button>
      {open && (
        <div className="sub">
          <p className="small muted">Optional: einzelne Tarife zählen. Sie zählen zu „{c.label}“, mit deren Provision und Ticket-Regel.</p>
          <ListEditor<Tariff>
            items={c.tariffs ?? []} onChange={(tariffs) => set({ tariffs })} max={MAX_TARIFFS} min={0} prefix="t" taken={taken}
            placeholder="Neuer Tarif, z. B. Tarif L"
          />
        </div>
      )}
    </div>
  );
}

export const CatEditor = ({ cats, basics, onChange }: { cats: Category[]; basics: Basic[]; onChange: (c: Category[]) => void }) => {
  const allIds = [...basics.map((b) => b.id), ...cats.flatMap((c) => [c.id, ...(c.tariffs ?? []).map((t) => t.id)])];
  return (
  <ListEditor<Category>
    items={cats} onChange={onChange} max={MAX_CATS} min={1} prefix="c" taken={allIds}
    placeholder="Neue Kategorie, z. B. Zubehör"
    extra={(c, set) => (
      <>
        <div className="toggles"><Switch label="zählt als Ticket" on={c.ticket} set={(b) => set({ ticket: b })} /></div>
        <TariffBlock c={c} taken={allIds} set={set} />
      </>
    )}
    note={(c) => (c.id === VVL_ID ? 'Grundlage für die Quote „VVL mit Option“' : c.id === KV_ID ? 'Grundlage für die Rückruf-Kette' : undefined)}
  />
  );
};

export const BasicEditor = ({ basics, cats, onChange }: { basics: Basic[]; cats: Category[]; onChange: (b: Basic[]) => void }) => (
  <ListEditor<Basic>
    items={basics} onChange={onChange} max={MAX_BASICS} min={0} prefix="b" taken={cats.flatMap((c) => [c.id, ...(c.tariffs ?? []).map((t) => t.id)])}
    placeholder="Neuer Punkt, z. B. Kasse gezählt"
  />
);
