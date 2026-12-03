import { useRef, useState } from 'react';
import type { Store } from '../App';
import type { Settings } from '../lib/model';
import { addMonths, fmtMonth, fmtRange } from '../lib/dates';
import { copyText } from '../lib/clip';
import { monthShareText } from '../lib/share';
import { decodeTemplate, encodeTemplate, templateMessage } from '../lib/template';
import { appUrl } from '../lib/platform';
import { MonthNav, NumField, Section, TimeField } from '../components';
import { BasicEditor, CatEditor, GoalFields, PushFields, RateFields, RuleFields } from './fields';

export function SettingsView({ store, month }: { store: Store; month: string }) {
  const s = store.settings;
  const current = store.period(store.today);
  const [m, setM] = useState(month);
  const cfg = store.settingsFor(m);
  const [importText, setImportText] = useState('');
  const [takeSettings, setTakeSettings] = useState(true);
  const [importMsg, setImportMsg] = useState('');
  const [tplText, setTplText] = useState('');
  const [tplPending, setTplPending] = useState<Settings | null>(null);
  const [tplMsg, setTplMsg] = useState('');
  const [url, setUrl] = useState(store.syncUrl);
  const fileRef = useRef<HTMLInputElement>(null);

  const doImport = async (text: string) => {
    try { setImportMsg(await store.importData(text, takeSettings)); setImportText(''); }
    catch (e) { setImportMsg('Import fehlgeschlagen: ' + (e as Error).message); }
  };
  const readTemplate = (text: string) => {
    try { setTplPending(decodeTemplate(text)); setTplMsg(''); }
    catch (e) { setTplPending(null); setTplMsg((e as Error).message); }
  };
  const shareTemplate = async () => {
    const text = templateMessage(encodeTemplate(store.settingsFor(current)), appUrl());
    if (navigator.share) {
      try { await navigator.share({ text }); return; }
      catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    store.toast((await copyText(text)) ? 'Vorlage kopiert – jetzt z. B. in WhatsApp einfügen' : 'Kopieren fehlgeschlagen');
  };

  return (
    <div className="stack">
      <Section title="Daten & Teilen">
        <p className="small muted">
          Speicher: {store.persisted === true ? 'dauerhaft (persistent) ✓' : store.persisted === false ? 'nicht dauerhaft – App zum Homescreen hinzufügen und regelmäßig sichern!' : 'Status unbekannt'}
          <br />Letztes Backup: {store.lastBackup ? new Date(store.lastBackup).toLocaleString('de-DE') : 'noch nie'}
        </p>
        <div className="grid2 actions-grid">
          <button type="button" className="btn inv" onClick={store.exportFile}>Backup sichern</button>
          <button type="button" className="btn" onClick={async () => {
            const ok = await copyText(store.exportJson());
            if (ok) await store.markBackup();
            store.toast(ok ? 'JSON kopiert' : 'Kopieren fehlgeschlagen');
          }}>JSON kopieren</button>
          <button type="button" className="btn" onClick={async () => store.toast((await copyText(monthShareText(month, store.days, store.settingsFor(month), store.today))) ? 'Monat kopiert' : 'Kopieren fehlgeschlagen')}>
            Monat für Chat
          </button>
          <button type="button" className="btn" onClick={() => document.getElementById('import')?.scrollIntoView({ behavior: 'smooth' })}>Import…</button>
        </div>
      </Section>

      <Section title="Ziele & Provision">
        <MonthNav label={fmtMonth(m)} sub={fmtRange(m, s.periodStart)} onPrev={() => setM(addMonths(m, -1))} onNext={() => setM(addMonths(m, 1))} />
        <p className="small muted">
          {m >= current
            ? `Gilt für ${fmtMonth(m)} und alle folgenden Monate. Vergangene Monate behalten ihre Ziele.`
            : `Nur für ${fmtMonth(m)} (vergangener Monat).`}
        </p>
        <h3>Monatsziele</h3>
        <GoalFields key={`g-${m}`} goals={cfg.goals} cats={s.cats} onChange={(goals) => store.saveMonthCfg(m, { goals, rates: cfg.rates })} />
        <h3>Provision pro Abschluss</h3>
        <RateFields key={`r-${m}`} rates={cfg.rates} cats={s.cats} onChange={(rates) => store.saveMonthCfg(m, { goals: cfg.goals, rates })} />
        <h3>PUSH-Provision pro Abschluss</h3>
        <p className="small muted">Gilt, sobald alle Kategorie-Ziele erreicht sind. 0 = kein PUSH.</p>
        <PushFields key={`p-${m}`} rates={cfg.rates} cats={s.cats} onChange={(rates) => store.saveMonthCfg(m, { goals: cfg.goals, rates })} />
      </Section>

      <Section title="Kategorien">
        <p className="small muted">Was du verkaufst und zählst. Namen, Reihenfolge und „zählt als Ticket“ gelten für alle Monate. Ziele und Provision pro Kategorie stellst du oben ein.</p>
        <CatEditor cats={s.cats} basics={s.basics} onChange={(cats) => store.saveSettings({ ...s, cats })} />
      </Section>

      <Section title="Basics (tägliche Checkliste)">
        <p className="small muted">Was du jeden Tag abhaken willst, z. B. für eine Prämie. Leer lassen = keine Basics.</p>
        <BasicEditor basics={s.basics} cats={s.cats} onChange={(basics) => store.saveSettings({ ...s, basics })} />
      </Section>

      <Section title="Arbeitszeit">
        <p className="small muted">Persönlich, wird nicht mit der Team-Vorlage geteilt. Wochenstunden laut Vertrag für dein Stundenkonto (0 = aus).</p>
        <div className="grid2">
          <NumField label="Stunden pro Woche" value={s.hours.week} onChange={(n) => store.saveSettings({ ...s, hours: { ...s.hours, week: Math.min(80, n) } })} />
          <NumField label="Standard-Pause min" int value={s.hours.pause} onChange={(n) => store.saveSettings({ ...s, hours: { ...s.hours, pause: Math.min(600, n) } })} />
          <TimeField label="Standardschicht von" value={s.hours.start} onChange={(v) => store.saveSettings({ ...s, hours: { ...s.hours, start: v } })} />
          <TimeField label="bis" value={s.hours.end} onChange={(v) => store.saveSettings({ ...s, hours: { ...s.hours, end: v } })} />
        </div>
        {s.hours.week > 0 && (
          <p className="small muted">Soll pro Arbeitstag: {(s.hours.week / Math.max(1, (s.sat ? 6 : 5) - s.free)).toLocaleString('de-DE', { maximumFractionDigits: 2 })} h ({s.hours.week} h ÷ {Math.max(1, (s.sat ? 6 : 5) - s.free)} Arbeitstage pro Woche)</p>
        )}
      </Section>

      <Section title="Regeln">
        <RuleFields s={s} onChange={(p) => store.saveSettings({ ...s, ...p })} />
      </Section>

      <div id="import" />
      <Section title="Import">
        <p className="small muted">Pro Tag gewinnt der neuere Stand. Gelöschte Tage bleiben gelöscht. Zahlen werden geprüft, unbekannte Felder ignoriert.</p>
        <div className="toggles">
          <button type="button" className={`toggle${takeSettings ? ' on' : ''}`} aria-pressed={takeSettings} onClick={() => setTakeSettings(!takeSettings)}>
            <span className="tick">{takeSettings ? '✓' : ''}</span><span>Einstellungen aus der Datei übernehmen</span>
          </button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json,text/plain" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) await doImport(await f.text());
          e.target.value = '';
        }} />
        <div className="stack top">
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}>Datei wählen…</button>
          <textarea rows={3} placeholder="…oder JSON hier einfügen" value={importText} onChange={(e) => setImportText(e.target.value)} aria-label="JSON einfügen" />
          <button type="button" className="btn" disabled={!importText.trim()} onClick={() => doImport(importText)}>Eingefügten Text importieren</button>
        </div>
        {importMsg && <p className="small strong">{importMsg}</p>}
      </Section>

      <Section title="Team-Vorlage">
        <p className="small muted">
          Teilt den App-Link mit deinen Kategorien, Basics, Zielen, Provisionssätzen und Regeln von {fmtMonth(current)}, z. B. in der WhatsApp-Gruppe. Deine Verkaufszahlen sind nicht enthalten.
        </p>
        <button type="button" className="btn" onClick={shareTemplate}>Vorlage teilen</button>
        <div className="stack top">
          <textarea rows={2} placeholder="Vorlage einfügen (ST1.…)" value={tplText} onChange={(e) => setTplText(e.target.value)} aria-label="Vorlage einfügen" />
          <div className="row">
            <button type="button" className="btn" disabled={!tplText.trim()} onClick={() => readTemplate(tplText)}>Vorlage prüfen</button>
            <button type="button" className="btn" onClick={async () => {
              try { const t = await navigator.clipboard.readText(); setTplText(t); readTemplate(t); }
              catch { setTplMsg('Kein Zugriff auf die Zwischenablage. Bitte ins Feld einfügen.'); }
            }}>Aus Zwischenablage</button>
          </div>
        </div>
        {tplMsg && <p className="small strong">{tplMsg}</p>}
        {tplPending && (
          <div className="confirm">
            <span>
              Vorlage übernehmen? Kategorien, Basics, Regeln sowie Ziele und Provisionssätze ab {fmtMonth(current)} werden ersetzt
              (Kategorien: {tplPending.cats.map((c) => c.label).join(', ')} · Provision Min {tplPending.goals.provMin ?? 0} €, Ziel {tplPending.goals.provMax ?? 0} €).
            </span>
            <div className="row">
              <button type="button" className="btn inv" onClick={async () => {
                await store.applyTemplate(tplPending);
                setTplPending(null); setTplText(''); setM(current);
                store.toast('Vorlage übernommen');
              }}>Übernehmen</button>
              <button type="button" className="btn" onClick={() => setTplPending(null)}>Abbrechen</button>
            </div>
          </div>
        )}
      </Section>

      <Section title="Google-Sheet-Sync (optional)">
        <p className="small muted">Web-App-URL deines Apps Scripts (siehe README). Sendet nach jeder Änderung eine Zeile pro Tag in <b>dein</b> Sheet. Leer = aus.</p>
        <label className="field">
          <span>Webhook-URL</span>
          <input type="url" inputMode="url" placeholder="https://script.google.com/macros/s/…/exec" value={url} onChange={(e) => setUrl(e.target.value.trim())} />
        </label>
        <div className="row top">
          <button type="button" className="btn" disabled={url === store.syncUrl || (!!url && !/^https:\/\/script\.google(usercontent)?\.com\//.test(url))}
            onClick={async () => { await store.setSyncUrl(url); store.toast('URL gespeichert'); }}>Speichern</button>
          <button type="button" className="btn" disabled={!store.syncUrl} onClick={async () => store.toast(await store.syncAll())}>Alles senden</button>
        </div>
        {store.syncState && <p className="small muted">{store.syncState}</p>}
      </Section>

      <Section title="Datenschutz">
        <p className="small muted">
          Alle Daten liegen nur auf diesem Gerät (IndexedDB). Es gibt kein Konto und keinen Server. Niemand außer dir sieht deine Zahlen, auch nicht Shopleitung oder Firma, außer du teilst sie selbst
          (Chat-Text, Backup, optionaler Google-Sync in dein eigenes Sheet). Kein Tracking. Bitte keine Kundendaten eintragen: keine Namen, Nummern oder Adressen.
        </p>
        <p className="small muted">Version vom {__APP_VERSION__}</p>
      </Section>
    </div>
  );
}
