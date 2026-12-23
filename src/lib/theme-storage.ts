const DB_NAME = "harbor-theme";
const DB_VERSION = 1;
const STORE = "kv";
/** The picture of the shared settings, and of a profile that chose none of its own. */
const BG_KEY = "bg";
const OWN_PREFIX = "bg:";
const LEGACY_LOCALSTORAGE_KEY = "harbor.theme.bg";

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDB(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === "undefined") {
      resolve(null);
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) {
        req.result.createObjectStore(STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
    req.onblocked = () => resolve(null);
  });
  return dbPromise;
}

function read(db: IDBDatabase, key: string): Promise<string | null> {
  return new Promise((resolve) => {
    const req = db.transaction(STORE, "readonly").objectStore(STORE).get(key);
    req.onsuccess = () => resolve(typeof req.result === "string" ? req.result : null);
    req.onerror = () => resolve(null);
  });
}

/** `own`: the profile whose settings are not shared with the others. */
export async function loadBgImage(own?: string): Promise<string | null> {
  const db = await openDB();
  if (!db) return readLegacy();
  try {
    if (own) {
      const mine = await read(db, OWN_PREFIX + own);
      if (mine != null) return mine || null;
    }
    const fromIDB = await read(db, BG_KEY);
    if (fromIDB) return fromIDB;
    const legacy = readLegacy();
    if (legacy) {
      await saveBgImage(legacy);
      try {
        localStorage.removeItem(LEGACY_LOCALSTORAGE_KEY);
      } catch {
        /* ignore */
      }
      return legacy;
    }
    return null;
  } catch {
    return readLegacy();
  }
}

export async function saveBgImage(data: string | null, own?: string): Promise<boolean> {
  const db = await openDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      // Empty means "no picture" for a profile: nothing there would mean "the shared one".
      const req = own ? store.put(data ?? "", OWN_PREFIX + own) : data == null ? store.delete(BG_KEY) : store.put(data, BG_KEY);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

/** The pictures of profiles with settings of their own, for a backup. */
export async function loadOwnBgImages(): Promise<Record<string, string>> {
  const db = await openDB();
  if (!db) return {};
  return new Promise((resolve) => {
    const out: Record<string, string> = {};
    const req = db.transaction(STORE, "readonly").objectStore(STORE).openCursor();
    req.onsuccess = () => {
      const at = req.result;
      if (!at) return resolve(out);
      const key = String(at.key);
      if (key.startsWith(OWN_PREFIX) && typeof at.value === "string") out[key.slice(OWN_PREFIX.length)] = at.value;
      at.continue();
    };
    req.onerror = () => resolve(out);
  });
}

function readLegacy(): string | null {
  try {
    return localStorage.getItem(LEGACY_LOCALSTORAGE_KEY);
  } catch {
    return null;
  }
}
