import type { DayMap, DayRecord } from './model';

const DB_NAME = 'shop-tracker';
const DB_VERSION = 1;
let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('days')) db.createObjectStore('days');
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    };
    req.onsuccess = () => {
      const db = req.result;
      // iOS trennt die Verbindung manchmal, wenn die App lange im Hintergrund war → beim nächsten Zugriff neu öffnen
      db.onclose = () => { dbp = null; };
      db.onversionchange = () => { db.close(); dbp = null; };
      resolve(db);
    };
    req.onerror = () => { dbp = null; reject(req.error); };
  });
  return dbp;
}

/** Einmal mit frischer Verbindung wiederholen, falls die alte abgerissen ist. */
async function retry<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); }
  catch { dbp = null; return await fn(); }
}

function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return retry(() => open().then((db) => new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    const r = fn(s);
    t.oncomplete = () => resolve(r ? r.result : (undefined as T));
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  })));
}

export const loadDays = () => retry(loadDays0);
async function loadDays0(): Promise<DayMap> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const out: DayMap = {};
    const req = db.transaction('days').objectStore('days').openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (c) { out[c.key as string] = c.value as DayRecord; c.continue(); } else resolve(out);
    };
    req.onerror = () => reject(req.error);
  });
}
export const putDay = (k: string, r: DayRecord) => tx('days', 'readwrite', (s) => { s.put(r, k); });
export const putDays = (map: DayMap) => retry(() => putDays0(map));
async function putDays0(map: DayMap) {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const t = db.transaction('days', 'readwrite');
    const s = t.objectStore('days');
    for (const [k, r] of Object.entries(map)) s.put(r, k);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
export const getMeta = <T>(k: string) => tx<T | undefined>('meta', 'readonly', (s) => s.get(k) as IDBRequest<T | undefined>);
export const setMeta = (k: string, v: unknown) => tx('meta', 'readwrite', (s) => { s.put(v, k); });

/** Persistenten Speicher anfordern; liefert true, wenn gewährt. */
export async function requestPersist(): Promise<boolean | null> {
  if (!navigator.storage?.persist) return null;
  try {
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch { return null; }
}
