import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** As much of IndexedDB as the store uses, with writes that can be refused. */
function fakeIndexedDb() {
  const stores = new Map<string, Map<string, unknown>>();
  const fake = {
    /** the error the next writes end with */
    refuse: null as DOMException | null,
    refused: 0,
    opened: 0,
    last: null as null | { onversionchange?: () => void },
    count: () => stores.get("blobs")?.size ?? 0,
    api: {
      open: () => {
        const req: Record<string, any> = {};
        let closed = false;
        const db: Record<string, any> = {
          createObjectStore: (name: string) => stores.set(name, new Map()),
          close: () => (closed = true),
          transaction: () => {
            if (closed) throw new DOMException("closed", "InvalidStateError");
            const tx: Record<string, any> = { error: null };
            const work: Array<() => void> = [];
            const later = (run: () => unknown) => {
              const r: Record<string, any> = {};
              work.push(() => {
                r.result = run();
                r.onsuccess?.();
              });
              return r;
            };
            tx.objectStore = (name: string) => {
              const s = stores.get(name)!;
              return {
                get: (k: string) => later(() => s.get(k)),
                getAll: () => later(() => [...s.values()]),
                getAllKeys: () => later(() => [...s.keys()]),
                delete: (k: string) => later(() => s.delete(k)),
                put: (v: unknown, k: string) => {
                  if (fake.refuse) tx.error = fake.refuse;
                  return later(() => s.set(k, v));
                },
              };
            };
            queueMicrotask(() => {
              if (tx.error) {
                fake.refused++;
                tx.onerror?.();
                return tx.onabort?.();
              }
              for (const w of work) w();
              tx.oncomplete?.();
            });
            return tx;
          },
        };
        fake.opened++;
        fake.last = db;
        req.result = db;
        queueMicrotask(() => {
          if (stores.size === 0) req.onupgradeneeded?.();
          req.onsuccess?.();
        });
        return req;
      },
    },
  };
  return fake;
}

describe("the picture store", () => {
  let idb: ReturnType<typeof fakeIndexedDb>;
  let store: typeof import("./store");
  const picture = () => new Blob([new Uint8Array(100)], { type: "image/png" });

  beforeEach(async () => {
    idb = fakeIndexedDb();
    vi.stubGlobal("indexedDB", idb.api);
    vi.resetModules();
    store = await import("./store");
    for (let i = 0; i < 10; i++) await store.writePicture(`u${i}`, picture());
    expect(idb.count()).toBe(10);
  });
  afterEach(() => void vi.unstubAllGlobals());

  it("makes room when the disk is full", async () => {
    idb.refuse = new DOMException("full", "QuotaExceededError");
    await store.writePicture("new", picture());
    expect(idb.refused).toBe(2);
    expect(idb.count()).toBeLessThan(6);
  });
  it("keeps every picture when a write fails for another reason", async () => {
    idb.refuse = new DOMException("no", "UnknownError");
    await store.writePicture("new", picture());
    expect(idb.count()).toBe(10);
    expect(store.onDisk("u0")).toBe(true);
    expect(store.onDisk("new")).toBe(false);
  });
  it("tells how much of its room is taken", async () => {
    expect(store.picturesFilled()).toBeCloseTo(10 / 6000, 5);
  });
  it("opens again after another window made it close", async () => {
    idb.last!.onversionchange!();
    await store.writePicture("new", picture());
    expect(idb.opened).toBe(2);
    expect(idb.count()).toBe(11);
    expect((await store.readPicture("u0"))?.size).toBe(100);
  });
});
