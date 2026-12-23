/**
 * Pictures kept on disk (IndexedDB), so a start can draw them before the network
 * answers. The least recently shown ones go first when the limits are reached.
 *
 * Any of this can fail (no room on the disk, storage switched off): every call
 * then behaves as if the picture were not there and the network is used.
 */
import { pickEvictions, type Entry } from "./evict";

const DB_NAME = "harbor-images";
const BLOBS = "blobs";
const META = "meta";
const MAX_BYTES = 300 * 1024 * 1024;
const MAX_ENTRIES = 6000;
const MAX_ONE = 8 * 1024 * 1024;
/** "Last shown" is written at most this often per picture. */
const TOUCH_MS = 60 * 60 * 1000;

let db: Promise<IDBDatabase | null> | null = null;
let index: Map<string, Entry> | null = null;
const touched = new Set<string>();
let touchTimer = 0;

function openDb(): Promise<IDBDatabase | null> {
  db ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(BLOBS);
        req.result.createObjectStore(META);
      };
      req.onsuccess = () => {
        const d = req.result;
        // Closed by another window or by the webview: opened again when needed.
        d.onversionchange = () => {
          d.close();
          db = null;
        };
        d.onclose = () => {
          db = null;
        };
        resolve(d);
      };
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return db;
}

/** Settles once it is known which pictures are on disk. */
export const storeReady: Promise<void> = (async () => {
  const found = new Map<string, Entry>();
  try {
    const d = typeof indexedDB === "undefined" ? null : await openDb();
    if (d) {
      const tx = d.transaction(META, "readonly").objectStore(META);
      const [keys, values] = await Promise.all([result(tx.getAllKeys()), result(tx.getAll())]);
      keys.forEach((k, i) => found.set(String(k), values[i] as Entry));
    }
  } catch {
    /* start empty */
  }
  index = found;
})();

function result<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((ok, no) => {
    req.onsuccess = () => ok(req.result);
    req.onerror = () => no(req.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((ok, no) => {
    tx.oncomplete = () => ok();
    // A failed request aborts its transaction; the reason is only known then.
    tx.onabort = () => no(tx.error);
  });
}

/** Whether the picture is on disk; undefined until that is known. */
export function onDisk(url: string): boolean | undefined {
  return index ? index.has(url) : undefined;
}

/** How long ago the picture was downloaded, in milliseconds. */
export function ageOnDisk(url: string): number {
  const e = index?.get(url);
  return e ? Date.now() - e.saved : 0;
}

export async function readPicture(url: string): Promise<Blob | null> {
  await storeReady;
  if (!index?.has(url)) return null;
  try {
    const d = await openDb();
    if (!d) return null;
    const blob = await result(d.transaction(BLOBS, "readonly").objectStore(BLOBS).get(url));
    if (!(blob instanceof Blob) || blob.size === 0) {
      void dropPictures([url]);
      return null;
    }
    touch(url);
    return blob;
  } catch {
    return null;
  }
}

export async function writePicture(url: string, blob: Blob): Promise<void> {
  await storeReady;
  if (!index || blob.size === 0 || blob.size > MAX_ONE) return;
  const entry: Entry = { size: blob.size, at: Date.now(), saved: Date.now() };
  const put = async () => {
    const d = await openDb();
    if (!d) return;
    const tx = d.transaction([BLOBS, META], "readwrite");
    tx.objectStore(BLOBS).put(blob, url);
    tx.objectStore(META).put(entry, url);
    await done(tx);
    index!.set(url, entry);
  };
  try {
    await put();
  } catch (e) {
    if ((e as DOMException | null)?.name !== "QuotaExceededError") return;
    // The disk is full: make room once, then do without.
    let bytes = 0;
    for (const e of index.values()) bytes += e.size;
    await dropPictures(pickEvictions(index, bytes / 2, MAX_ENTRIES));
    await put().catch(() => {});
  }
  await dropPictures(pickEvictions(index, MAX_BYTES, MAX_ENTRIES));
}

export async function dropPictures(urls: string[]): Promise<void> {
  if (!urls.length) return;
  for (const u of urls) index?.delete(u);
  try {
    const d = await openDb();
    if (!d) return;
    const tx = d.transaction([BLOBS, META], "readwrite");
    for (const u of urls) {
      tx.objectStore(BLOBS).delete(u);
      tx.objectStore(META).delete(u);
    }
    await done(tx);
  } catch {
    /* they stay on disk until the next round */
  }
}

function touch(url: string): void {
  const e = index?.get(url);
  if (!e || Date.now() - e.at < TOUCH_MS) return;
  e.at = Date.now();
  touched.add(url);
  if (touchTimer) return;
  touchTimer = window.setTimeout(async () => {
    touchTimer = 0;
    const urls = [...touched];
    touched.clear();
    try {
      const d = await openDb();
      const store = d?.transaction(META, "readwrite").objectStore(META);
      for (const u of urls) {
        const now = index?.get(u);
        if (now) store?.put(now, u);
      }
    } catch {
      /* only the order of eviction is affected */
    }
  }, 5000);
}
