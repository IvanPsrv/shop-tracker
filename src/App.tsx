import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type Day, type DayMap, type DayRecord, type MonthCfg, type MonthCfgs, type Settings, defaultSettings, emptyDay, forMonth, isDeleted, liveDay } from './lib/model';
import { type Celebration, type Ctx, celebrations } from './lib/gamify';
import { haptic } from './lib/haptics';
import { Celebrate, TabIcon } from './fx';
import { getMeta, loadDays, putDay, putDays, requestPersist, setMeta } from './lib/db';
import { periodOf, todayKey } from './lib/dates';
import { buildExport, isLegacyDay, isLegacySettings, mergeCfgs, mergeDays, parseImport, sanitizeCfgs, sanitizeDay, sanitizeSettings } from './lib/importExport';
import { pushRows, syncRow } from './lib/sync';
import { shareOrDownload } from './lib/clip';
import { needsInstallHint } from './lib/platform';
import { addToJournal, dropFromJournal, readJournal } from './lib/journal';
import { InstallHint } from './components';
import { Overview } from './views/Overview';
import { DayEntry } from './views/DayEntry';
import { History } from './views/History';
import { Today } from './views/Today';
import { SettingsView } from './views/Settings';
import { Setup } from './views/Setup';

export type Tab = 'heute' | 'tag' | 'monat' | 'verlauf' | 'einst';
const TABS: { id: Tab; label: string }[] = [
  { id: 'heute', label: 'Heute' },
  { id: 'monat', label: 'Monat' },
  { id: 'tag', label: 'Tag' },
  { id: 'verlauf', label: 'Verlauf' },
  { id: 'einst', label: 'Mehr' },
];
const BACKUP_DAYS = 7;

export interface ToastAction { label: string; run: () => void; primary?: boolean }

export interface Store {
  /** Regeln + Ziele/Sätze als Vorgabe für neue Monate */
  settings: Settings;
  /** Einstellungen mit den Zielen/Sätzen, die im Monat gelten */
  settingsFor: (ym: string) => Settings;
  /** Abrechnungszeitraum (Monat) eines Tages */
  period: (k: string) => string;
  days: DayMap;
  today: string;
  saveDay: (k: string, d: Day) => Promise<void>;
  /** Schnelleingabe: Tag sofort ändern (ohne Verzögerung); `quiet` = keine Meilenstein-Feier */
  bump: (k: string, fn: (d: Day) => Day, quiet?: boolean) => Promise<void>;
  /** Kontext für Serien/Rekorde (stabil, solange sich Einstellungen nicht ändern) */
  ctx: Ctx;
  deleteDay: (k: string) => Promise<void>;
  saveSettings: (s: Settings) => Promise<void>;
  saveMonthCfg: (ym: string, cfg: MonthCfg) => Promise<void>;
  applyTemplate: (s: Settings) => Promise<void>;
  finishSetup: (s: Settings) => Promise<void>;
  exportJson: () => string;
  exportFile: () => Promise<void>;
  markBackup: () => Promise<void>;
  importData: (text: string, takeSettings: boolean) => Promise<string>;
  lastBackup: number | null;
  persisted: boolean | null;
  syncUrl: string;
  setSyncUrl: (u: string) => Promise<void>;
  syncAll: () => Promise<string>;
  syncState: string;
  toast: (msg: string, ...actions: ToastAction[]) => void;
}

function useWide() {
  const q = '(min-width: 900px)';
  const [wide, setWide] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const h = () => setWide(m.matches);
    m.addEventListener('change', h);
    return () => m.removeEventListener('change', h);
  }, []);
  return wide;
}

export function App() {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [cfgs, setCfgs] = useState<MonthCfgs>({});
  const [days, setDays] = useState<DayMap>({});
  const [lastBackup, setLastBackup] = useState<number | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [syncUrl, setSyncUrlState] = useState('');
  const [syncState, setSyncState] = useState('');
  const [today, setToday] = useState(todayKey());
  const [tab, setTab] = useState<Tab>('heute');
  const [party, setParty] = useState<(Celebration & { id: number }) | null>(null);
  const [date, setDate] = useState(today);
  const [month, setMonth] = useState(periodOf(today));
  const [toastState, setToastState] = useState<{ id: number; msg: string; actions: ToastAction[] } | null>(null);
  const [saveError, setSaveError] = useState(false);
  const wide = useWide();
  const daysRef = useRef(days); daysRef.current = days;
  const settingsRef = useRef(settings); settingsRef.current = settings;
  const cfgsRef = useRef(cfgs); cfgsRef.current = cfgs;
  const syncUrlRef = useRef(syncUrl); syncUrlRef.current = syncUrl;

  const toast = useCallback((msg: string, ...actions: ToastAction[]) => {
    const id = Date.now() + Math.random();
    setToastState({ id, msg, actions });
    setTimeout(() => setToastState((c) => (c?.id === id ? null : c)), actions.length ? 6000 : 2600);
  }, []);

  /** Tage aus dem Notfall-Zwischenspeicher in IndexedDB nachtragen */
  const flushJournal = useCallback(async () => {
    const j = readJournal();
    const keys = Object.keys(j);
    if (!keys.length) { setSaveError(false); return true; }
    const cur = daysRef.current;
    const todo = Object.fromEntries(keys.filter((k) => !cur[k] || j[k].ts >= cur[k].ts).map((k) => [k, j[k]]));
    try {
      await putDays(todo);
      dropFromJournal(j);
      setSaveError(false);
      return true;
    } catch {
      setSaveError(true);
      return false;
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [d, s, c, lb, url] = await Promise.all([
          loadDays(), getMeta<unknown>('settings'), getMeta<unknown>('monthCfgs'), getMeta<number>('lastBackup'), getMeta<string>('syncUrl'),
        ]);
        // Umwandlung älterer Stände (feste Kategorien) ins aktuelle Format – Zeitstempel bleiben unverändert.
        const migrated: DayMap = {};
        for (const [k, r] of Object.entries(d)) if (isLegacyDay(r)) { const x = sanitizeDay(r); if (x) migrated[k] = x; }
        if (Object.keys(migrated).length) await putDays(migrated);
        // Alle Tage im Speicher ins aktuelle Format bringen (neue Felder ergänzen), ohne sie neu zu schreiben.
        const clean0: DayMap = {};
        for (const [k, r] of Object.entries({ ...d, ...migrated })) { const x = sanitizeDay(r); if (x) clean0[k] = x; }
        // Nicht gespeicherte Eingaben aus dem Notfall-Zwischenspeicher übernehmen
        const pend: DayMap = {};
        for (const [k, r] of Object.entries(readJournal())) { const x = sanitizeDay(r); if (x) pend[k] = x; }
        const { merged: all, changed } = mergeDays(clean0, pend);
        if (changed.length) {
          try { await putDays(Object.fromEntries(changed.map((k) => [k, all[k]]))); dropFromJournal(pend); }
          catch { setSaveError(true); }
        } else if (Object.keys(pend).length) dropFromJournal(pend);
        daysRef.current = all;
        setDays(all);
        if (s) {
          const clean = sanitizeSettings(s);
          if (isLegacySettings(s)) await setMeta('settings', clean);
          settingsRef.current = clean;
          setSettings(clean);
          setMonth(periodOf(todayKey(), clean.periodStart));
        } else setNeedsSetup(true);
        setCfgs(sanitizeCfgs(c));
        setLastBackup(lb ?? null);
        setSyncUrlState(url ?? '');
        setLoaded(true);
        setPersisted(await requestPersist());
      } catch (e) {
        setError('Speicher (IndexedDB) nicht verfügbar: ' + (e as Error).message);
      }
    })();
    // „Heute“ aktualisieren: jede Minute und sofort, wenn die App aus dem Hintergrund zurückkommt
    // (iOS pausiert Timer im Hintergrund – sonst landet der erste Tipp am Morgen auf gestern).
    const upd = () => setToday(todayKey());
    const t = setInterval(upd, 60_000);
    const vis = () => { if (document.visibilityState === 'visible') { upd(); void flushJournal(); } };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('focus', upd);
    window.addEventListener('pageshow', upd);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('focus', upd);
      window.removeEventListener('pageshow', upd);
    };
  }, [flushJournal]);

  // ---- Google-Sync (optional) ----
  const flushSync = useCallback(async () => {
    const url = syncUrlRef.current;
    if (!url || !navigator.onLine) return;
    const pending = (await getMeta<string[]>('syncPending')) ?? [];
    if (!pending.length) return;
    try {
      await pushRows(url, pending.map((k) => syncRow(k, daysRef.current, forMonth(settingsRef.current, cfgsRef.current, periodOf(k, settingsRef.current.periodStart)))));
      const now = (await getMeta<string[]>('syncPending')) ?? [];
      await setMeta('syncPending', now.filter((k) => !pending.includes(k)));
      setSyncState(`Sync ${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`);
    } catch {
      setSyncState('Sync ausstehend (offline?)');
    }
  }, []);
  const queueSync = useCallback(async (keys: string[]) => {
    if (!syncUrlRef.current) return;
    const p = new Set((await getMeta<string[]>('syncPending')) ?? []);
    keys.forEach((k) => p.add(k));
    await setMeta('syncPending', [...p]);
    setTimeout(flushSync, 1500);
  }, [flushSync]);
  useEffect(() => {
    window.addEventListener('online', flushSync);
    return () => window.removeEventListener('online', flushSync);
  }, [flushSync]);

  const persistCfgs = useCallback(async (next: MonthCfgs) => {
    cfgsRef.current = next;
    setCfgs(next);
    await setMeta('monthCfgs', next);
  }, []);
  const saveSettings = useCallback(async (s: Settings) => {
    if (s.periodStart !== settingsRef.current.periodStart) setMonth(periodOf(todayKey(), s.periodStart));
    settingsRef.current = s;
    setSettings(s);
    await setMeta('settings', s);
  }, []);
  /** Ziele eines Monats ändern; ab dem aktuellen Monat werden sie auch Vorgabe für alle folgenden. */
  const saveMonthCfg = useCallback(async (ym: string, cfg: MonthCfg) => {
    await persistCfgs({ ...cfgsRef.current, [ym]: cfg });
    if (ym >= periodOf(todayKey(), settingsRef.current.periodStart)) await saveSettings({ ...settingsRef.current, goals: cfg.goals, rates: cfg.rates });
  }, [persistCfgs, saveSettings]);
  const applyTemplate = useCallback(async (tpl: Settings) => {
    // Arbeitszeit-Einstellungen sind persönlich und nicht Teil der Vorlage
    const s = { ...tpl, hours: settingsRef.current.hours };
    await saveSettings(s);
    await saveMonthCfg(periodOf(todayKey(), s.periodStart), { goals: s.goals, rates: s.rates });
  }, [saveSettings, saveMonthCfg]);

  const writeDay = useCallback(async (k: string, rec: DayRecord) => {
    const ym = periodOf(k, settingsRef.current.periodStart);
    // Erster Eintrag im Monat: Ziele/Sätze für diesen Monat festschreiben, damit spätere Änderungen ihn nicht verändern.
    if (!isDeleted(rec) && !cfgsRef.current[ym]) {
      const s = settingsRef.current;
      await persistCfgs({ ...cfgsRef.current, [ym]: { goals: s.goals, rates: s.rates } });
    }
    daysRef.current = { ...daysRef.current, [k]: rec };
    setDays(daysRef.current);
    try {
      await putDay(k, rec);
      dropFromJournal({ [k]: rec });
    } catch {
      // Nicht verloren: Notfall-Zwischenspeicher + Hinweis; wird beim nächsten Öffnen nachgetragen
      addToJournal(k, rec);
      setSaveError(true);
    }
    queueSync([k]);
  }, [queueSync, persistCfgs]);

  const ctx = useMemo<Ctx>(() => ({
    sFor: (ym) => forMonth(settings, cfgs, ym),
    period: (k) => periodOf(k, settings.periodStart),
  }), [settings, cfgs]);

  const bump = useCallback(async (k: string, fn: (d: Day) => Day, quiet = false) => {
    const before = daysRef.current;
    const cur = liveDay(before[k]) ?? emptyDay();
    await writeDay(k, { ...fn({ ...cur, cnt: { ...cur.cnt }, checks: { ...cur.checks } }), ts: Date.now() });
    if (quiet) return;
    const s = settingsRef.current;
    const c: Ctx = { sFor: (ym) => forMonth(s, cfgsRef.current, ym), period: (x) => periodOf(x, s.periodStart) };
    const ev = celebrations(before, daysRef.current, k, c, todayKey())[0];
    if (ev) { haptic(true); setParty({ ...ev, id: Date.now() }); }
  }, [writeDay]);

  const exportJson = useCallback(() => JSON.stringify(buildExport(settingsRef.current, daysRef.current, cfgsRef.current), null, 1), []);
  const markBackup = useCallback(async () => { const n = Date.now(); setLastBackup(n); await setMeta('lastBackup', n); }, []);

  const store: Store = {
    settings, days, today, lastBackup, persisted, syncUrl, syncState, toast,
    settingsFor: (ym) => forMonth(settings, cfgs, ym),
    period: (k) => periodOf(k, settings.periodStart),
    saveDay: (k, d) => writeDay(k, { ...d, ts: Date.now() }),
    bump,
    ctx,
    deleteDay: async (k) => {
      const prev = daysRef.current[k];
      await writeDay(k, { del: true, ts: Date.now() });
      if (prev && !isDeleted(prev)) toast('Tag gelöscht', { label: 'Rückgängig', run: () => { void writeDay(k, { ...prev, ts: Date.now() }); } });
    },
    saveSettings,
    saveMonthCfg,
    applyTemplate,
    finishSetup: async (s) => { await applyTemplate(s); setNeedsSetup(false); setTab('heute'); },
    exportJson,
    markBackup,
    exportFile: async () => {
      const r = await shareOrDownload(`shop-tracker-${todayKey()}.json`, exportJson());
      if (r !== 'cancelled') { await markBackup(); toast(r === 'shared' ? 'Backup geteilt' : 'Backup heruntergeladen'); }
    },
    importData: async (text, takeSettings) => {
      const p = parseImport(text);
      const { merged, changed } = mergeDays(daysRef.current, p.days);
      await putDays(Object.fromEntries(changed.map((k) => [k, merged[k]])));
      daysRef.current = merged;
      setDays(merged);
      await persistCfgs(mergeCfgs(cfgsRef.current, p.cfgs, takeSettings));
      if (takeSettings && p.settings) { await saveSettings(p.settings); setNeedsSetup(false); }
      const total = Object.keys(p.days).length;
      return `${total} Tage in der Datei · ${changed.length} übernommen · ${total - changed.length} unverändert (lokal neuer/gleich)` +
        (p.skipped.length ? ` · ${p.skipped.length} ungültig übersprungen` : '') +
        (takeSettings && p.settings ? ' · Einstellungen übernommen' : '');
    },
    setSyncUrl: async (u) => { setSyncUrlState(u); syncUrlRef.current = u; await setMeta('syncUrl', u); },
    syncAll: async () => {
      if (!syncUrlRef.current) return 'Keine URL hinterlegt.';
      await queueSync(Object.keys(daysRef.current));
      await flushSync();
      return 'Alle Tage gesendet.';
    },
  };

  const closeParty = useCallback(() => setParty(null), []);
  const openDay = (k: string) => { setDate(k); setTab('tag'); window.scrollTo(0, 0); };

  const toastEl = toastState && (
    <div className="toast" role="status">
      <span>{toastState.msg}</span>
      {toastState.actions.map((a) => (
        <button type="button" key={a.label} className={a.primary ? 'primary' : undefined} onClick={() => { setToastState(null); a.run(); }}>{a.label}</button>
      ))}
    </div>
  );

  if (error) return <main className="app"><div className="card"><h2>Fehler</h2><p>{error}</p></div></main>;
  if (!loaded) return <main className="app"><p className="muted pad">Lade…</p></main>;
  if (needsSetup) return <><main className="app"><Setup store={store} /></main>{toastEl}</>;

  const backupDue = Object.keys(days).length > 0 && (!lastBackup || Date.now() - lastBackup > BACKUP_DAYS * 864e5);
  const todayView = <Today store={store} openDay={openDay} />;
  const other = (t: Tab) => {
    switch (t) {
      case 'tag': return <DayEntry store={store} date={date} setDate={setDate} />;
      case 'verlauf': return <History store={store} month={month} setMonth={setMonth} openDay={openDay} />;
      case 'einst': return <SettingsView store={store} month={month} />;
      default: return <Overview store={store} month={month} setMonth={setMonth} openDay={openDay} />;
    }
  };

  return (
    <>
      <main className={`app${wide ? ' wide' : ''}`}>
        {needsInstallHint() && <InstallHint />}
        {saveError && (
          <div className="banner danger" role="alert">
            <span>Speichern hat gerade nicht geklappt. Deine Eingaben sind zwischengespeichert.</span>
            <button type="button" className="btn small inv" onClick={async () => toast((await flushJournal()) ? 'Gespeichert ✓' : 'Noch nicht – bitte App schließen und neu öffnen')}>Erneut speichern</button>
          </div>
        )}
        {backupDue && (
          <div className="banner">
            <span>{lastBackup ? `Letztes Backup vor ${Math.floor((Date.now() - lastBackup) / 864e5)} Tagen.` : 'Noch kein Backup.'}</span>
            <button type="button" className="btn small inv" onClick={store.exportFile}>Jetzt sichern</button>
          </div>
        )}
        {wide ? (
          <div className="cols">
            <div>{todayView}</div>
            <div>{other(tab === 'heute' ? 'monat' : tab)}</div>
          </div>
        ) : tab === 'heute' ? todayView : other(tab)}
      </main>
      <nav className="tabs">
        {TABS.filter((t) => !(wide && t.id === 'heute')).map((t) => {
          const on = tab === t.id || (wide && tab === 'heute' && t.id === 'monat');
          return (
            <button type="button" key={t.id} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined}
              onClick={() => { if (t.id === 'tag' && tab !== 'tag') setDate(todayKey()); setTab(t.id); window.scrollTo(0, 0); }}>
              <TabIcon id={t.id} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>
      {toastEl}
      {party && <Celebrate ev={party} onDone={closeParty} />}
    </>
  );
}
