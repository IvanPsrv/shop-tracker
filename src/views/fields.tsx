import { type Goals, type Rates, type Settings, TICKET_KEYS, TICKET_LABELS } from '../lib/model';
import { NumField, Switch } from '../components';

const GOAL_FIELDS: [keyof Goals, string][] = [
  ['provMin', 'Provision Minimum €'], ['provMax', 'Provision Ziel €'], ['tickets', 'Tickets gesamt'],
  ['neu', 'NEU'], ['vvl', 'VVL'], ['dsl', 'DSL'], ['kv', 'KV (Rückruf)'],
];

export const GoalFields = ({ goals, onChange }: { goals: Goals; onChange: (g: Goals) => void }) => (
  <div className="grid2">
    {GOAL_FIELDS.map(([k, l]) => <NumField key={k} label={l} int value={goals[k]} onChange={(n) => onChange({ ...goals, [k]: n })} />)}
  </div>
);

export const RateFields = ({ rates, onChange }: { rates: Rates; onChange: (r: Rates) => void }) => (
  <div className="grid2">
    {TICKET_KEYS.map((k) => <NumField key={k} label={`${TICKET_LABELS[k]} €`} value={rates[k]} onChange={(n) => onChange({ ...rates, [k]: n })} />)}
  </div>
);

export const RuleFields = ({ s, onChange }: { s: Settings; onChange: (p: Partial<Settings>) => void }) => (
  <>
    <div className="grid2">
      <NumField label="VVL+-Ziel in %" int value={s.vvlPlus} onChange={(n) => onChange({ vvlPlus: Math.min(100, n) })} />
      <NumField label="Basics-Prämie €" value={s.bonus} onChange={(n) => onChange({ bonus: n })} />
      <NumField label="Freie Tage pro Woche" int value={s.free} onChange={(n) => onChange({ free: Math.min(6, n) })} />
    </div>
    <div className="toggles">
      <Switch label="Samstag ist Arbeitstag" on={s.sat} set={(b) => onChange({ sat: b })} />
      <Switch label="KV zählt als Ticket" on={s.kvTicket} set={(b) => onChange({ kvTicket: b })} />
    </div>
    <p className="small muted">Feiertage in Niedersachsen werden automatisch abgezogen. In angebrochenen Wochen am Monatsrand zählt das Frei-Kontingent anteilig.</p>
  </>
);
