/**
 * Things kept on disk (IndexedDB), so a start can show them before the network
 * answers. The least recently used ones go first when the limits are reached.
 *
 * Any of this can fail (no room on the disk, storage switched off): every call
 * then behaves as if the thing were not there and the network is used.
 */

/** `at`: last used. `saved`: when it was downloaded. */
export type Entry = { size: number; at: number; saved: number };

/** The ones to drop, least recently used first, so that the store is back under
 *  90% of its limits. Nothing is dropped while it is within them. */
export function pickEvictions(entries: Map<string, Entry>, maxBytes: number, maxEntries: number): string[] {
  let bytes = 0;
  for (const e of entries.values()) bytes += e.size;
  let count = entries.size;
  if (bytes <= maxBytes && count <= maxEntries) return [];
  const out: string[] = [];
  for (const [url, e] of [...entries].sort((a, b) => a[1].at - b[1].at)) {
    if (bytes <= maxBytes * 0.9 && count <= maxEntries * 0.9) break;
    out.push(url);
    bytes -= e.size;
    count--;
  }
  return out;
}

const BLOBS = "blobs";
const META = "meta";
/** "Last used" is written at most this often per thing. */
const TOUCH_MS = 60 * 60 * 1000;

type Limits<T> = {
  bytes: number;
  entries: number;
  /** of a single one */
  one: number;
  size: (value: T) => number;
  /** false: what is on disk is damaged */
  whole: (value: unknown) => boolean;
};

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

export function diskStore<T>(name: string, limits: Limits<T>) {
  let db: Promise<IDBDatabase | null> | null = null;
  let index: Map<string, Entry> | null = null;
  const touched = new Set<string>();
  let touchTimer = 0;

  function openDb(): Promise<IDBDatabase | null> {
    db ??= new Promise((resolve) => {
      try {
        const req = indexedDB.open(name, 1);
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

  /** Settles once it is known what is on disk. */
  const ready: Promise<void> = (async () => {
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

  /** Whether it is on disk; undefined until that is known. */
  const has = (key: string): boolean | undefined => (index ? index.has(key) : undefined);

  /** How much of its room is taken, 0 to 1; full until that is known. */
  function filled(): number {
    if (!index) return 1;
    let bytes = 0;
    for (const e of index.values()) bytes += e.size;
    return Math.max(bytes / limits.bytes, index.size / limits.entries);
  }

  /** How long ago it was downloaded, in milliseconds. */
  function age(key: string): number {
    const e = index?.get(key);
    return e ? Date.now() - e.saved : 0;
  }

  async function read(key: string): Promise<T | null> {
    await ready;
    if (!index?.has(key)) return null;
    try {
      const d = await openDb();
      if (!d) return null;
      const value = await result(d.transaction(BLOBS, "readonly").objectStore(BLOBS).get(key));
      if (!limits.whole(value)) {
        void drop([key]);
        return null;
      }
      touch(key);
      return value as T;
    } catch {
      return null;
    }
  }

  async function write(key: string, value: T): Promise<void> {
    await ready;
    const size = limits.size(value);
    if (!index || size === 0 || size > limits.one) return;
    const entry: Entry = { size, at: Date.now(), saved: Date.now() };
    const put = async () => {
      const d = await openDb();
      if (!d) return;
      const tx = d.transaction([BLOBS, META], "readwrite");
      tx.objectStore(BLOBS).put(value, key);
      tx.objectStore(META).put(entry, key);
      await done(tx);
      index!.set(key, entry);
    };
    try {
      await put();
    } catch (e) {
      if ((e as DOMException | null)?.name !== "QuotaExceededError") return;
      // The disk is full: make room once, then do without.
      let bytes = 0;
      for (const e of index.values()) bytes += e.size;
      await drop(pickEvictions(index, bytes / 2, limits.entries));
      await put().catch(() => {});
    }
    await drop(pickEvictions(index, limits.bytes, limits.entries));
  }

  async function drop(keys: string[]): Promise<void> {
    if (!keys.length) return;
    for (const k of keys) index?.delete(k);
    try {
      const d = await openDb();
      if (!d) return;
      const tx = d.transaction([BLOBS, META], "readwrite");
      for (const k of keys) {
        tx.objectStore(BLOBS).delete(k);
        tx.objectStore(META).delete(k);
      }
      await done(tx);
    } catch {
      /* they stay on disk until the next round */
    }
  }

  function touch(key: string): void {
    const e = index?.get(key);
    if (!e || Date.now() - e.at < TOUCH_MS) return;
    e.at = Date.now();
    touched.add(key);
    if (touchTimer) return;
    touchTimer = window.setTimeout(async () => {
      touchTimer = 0;
      const keys = [...touched];
      touched.clear();
      try {
        const d = await openDb();
        const store = d?.transaction(META, "readwrite").objectStore(META);
        for (const k of keys) {
          const now = index?.get(k);
          if (now) store?.put(now, k);
        }
      } catch {
        /* only the order of eviction is affected */
      }
    }, 5000);
  }

  return { ready, has, filled, age, read, write, drop };
}
