import { useRef, useState } from 'react';
import type { Store } from '../App';
import { type Settings, defaultSettings } from '../lib/model';
import { decodeTemplate } from '../lib/template';
import { needsInstallHint } from '../lib/platform';
import { InstallHint, Section } from '../components';
import { BasicEditor, CatEditor, GoalFields, PushFields, RateFields, RuleFields } from './fields';

/** Ersteinrichtung: eigene Zielvereinbarung eintragen oder Team-Vorlage übernehmen. */
export function Setup({ store }: { store: Store }) {
  const [s, setS] = useState<Settings>(defaultSettings);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const apply = (text: string) => {
    try {
      setS(decodeTemplate(text));
      setCode('');
      setMsg('Vorlage übernommen ✓ Prüfe unten deine persönlichen Ziele.');
    } catch (e) { setMsg((e as Error).message); }
  };
  const paste = async () => {
    try { apply(await navigator.clipboard.readText()); }
    catch { setMsg('Kein Zugriff auf die Zwischenablage. Bitte den Code ins Feld einfügen.'); }
  };

  return (
    <div className="stack">
      <div className="intro">
        <h1>Shop-Tracker</h1>
        <p>Dein persönlicher Verkaufs-Coach: Tagesziel, Soll-Stand, Hochrechnung und Provision auf einen Blick.</p>
        <p className="small muted">Deine Zahlen bleiben nur auf diesem Gerät. Keine Anmeldung, kein Server, niemand sonst sieht sie.</p>
      </div>
      {needsInstallHint() && <InstallHint />}

      <Section title="Team-Vorlage (optional)">
        <p className="small muted">Hast du einen Vorlagen-Code von Kolleg:innen bekommen? Nachricht kopieren und hier einfügen.</p>
        <div className="stack">
          <button type="button" className="btn" onClick={paste}>Aus Zwischenablage einfügen</button>
          <textarea rows={2} placeholder="ST1.…" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Vorlagen-Code" />
          <button type="button" className="btn" disabled={!code.trim()} onClick={() => apply(code)}>Vorlage übernehmen</button>
        </div>
        {msg && <p className="small strong">{msg}</p>}
      </Section>

      <Section title="Was verkaufst du?">
        <p className="small muted">Deine Abschluss-Kategorien. Passt schon? Dann einfach weiter. Umbenennen, löschen oder ergänzen geht auch später.</p>
        <CatEditor cats={s.cats} basics={s.basics} onChange={(cats) => setS({ ...s, cats })} />
      </Section>

      <Section title="Deine Monatsziele">
        <p className="small muted">Aus deiner Zielvereinbarung. 0 oder leer = kein Ziel.</p>
        <GoalFields goals={s.goals} cats={s.cats} onChange={(goals) => setS({ ...s, goals })} />
      </Section>
      <Section title="Provision pro Abschluss">
        <p className="small muted">Für die Schätzung, solange du keinen Wert aus dem Live-Report einträgst.</p>
        <RateFields rates={s.rates} cats={s.cats} onChange={(rates) => setS({ ...s, rates })} />
        <h3>PUSH (optional)</h3>
        <p className="small muted">Höhere Provision, sobald alle Kategorie-Ziele erreicht sind. 0 = kein PUSH.</p>
        <PushFields rates={s.rates} cats={s.cats} onChange={(rates) => setS({ ...s, rates })} />
      </Section>
      <Section title="Basics (tägliche Checkliste)">
        <BasicEditor basics={s.basics} cats={s.cats} onChange={(basics) => setS({ ...s, basics })} />
      </Section>
      <Section title="Regeln">
        <RuleFields s={s} onChange={(p) => setS({ ...s, ...p })} />
      </Section>

      <button type="button" className="btn inv" disabled={busy} onClick={async () => { setBusy(true); await store.finishSetup(s); }}>
        Los geht’s
      </button>
      <p className="small muted center">Alles lässt sich später unter „Mehr“ ändern.</p>

      <Section title="Neues Handy?">
        <p className="small muted">Backup-Datei (JSON) aus der alten Installation wiederherstellen.</p>
        <input ref={fileRef} type="file" accept="application/json,.json,text/plain" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try { setMsg(await store.importData(await f.text(), true)); } catch (err) { setMsg('Import fehlgeschlagen: ' + (err as Error).message); }
        }} />
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}>Backup wiederherstellen…</button>
      </Section>
    </div>
  );
}
