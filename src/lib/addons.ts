import { safeFetch as fetch } from "@/lib/safe-fetch";
import type { Meta } from "./cinemeta";
import { fetchManifestAt, filterEnabled, loadInstalled } from "./addon-store";
import { noteUnanswered } from "@/lib/feed/unanswered";

const STREMIO_API = "https://api.strem.io/api";
const MAX_ROWS = 24;

export type CatalogDef = {
  id: string;
  type: string;
  name: string;
  extra?: Array<{ name: string; isRequired?: boolean; options?: string[] }>;
};

export type AddonResource =
  | string
  | { name: string; types?: string[]; idPrefixes?: string[] };

export type Addon = {
  manifest: {
    id: string;
    name: string;
    version?: string;
    description?: string;
    logo?: string;
    background?: string;
    contactEmail?: string;
    catalogs?: CatalogDef[];
    resources?: AddonResource[];
    types?: string[];
    idPrefixes?: string[];
    behaviorHints?: {
      adult?: boolean;
      p2p?: boolean;
      configurable?: boolean;
      configurationRequired?: boolean;
    };
  };
  transportUrl: string;
};

export type CatalogExtra = { name: string; value: string };

export type AddonCatalogCursor = {
  base: string;
  type: string;
  id: string;
  extras?: CatalogExtra[];
};

export type AddonRow = {
  key: string;
  type: string;
  name: string;
  metas: Meta[];
  more?: AddonCatalogCursor;
};

export function addonAccepts(addon: Addon, resource: string, type: string, id: string): boolean {
  const m = addon.manifest;
  const resources = m.resources ?? [];
  const specific = resources.filter(
    (r): r is { name: string; types?: string[]; idPrefixes?: string[] } =>
      typeof r === "object" && r.name === resource,
  );
  if (specific.length > 0) {
    return specific.some((r) => {
      const typeOk = Array.isArray(r.types) && r.types.includes(type);
      const idOk =
        !r.idPrefixes || r.idPrefixes.length === 0 || r.idPrefixes.some((p) => id.startsWith(p));
      return typeOk && idOk;
    });
  }
  if (!resources.some((r) => r === resource)) return false;
  if (!m.types || !m.types.includes(type)) return false;
  if (m.idPrefixes && m.idPrefixes.length > 0 && !m.idPrefixes.some((p) => id.startsWith(p))) {
    return false;
  }
  return true;
}

/** `onUnreachable`: there was no answer, which is not the same as a refusal. */
async function call<T>(path: string, body: object, onUnreachable?: () => void): Promise<T | null> {
  try {
    const res = await fetch(`${STREMIO_API}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    // Its refusals come with status 200: anything else is from something in between.
    if (!res.ok) {
      onUnreachable?.();
      return null;
    }
    const json = await res.json();
    return (json.result ?? null) as T | null;
  } catch {
    onUnreachable?.();
    return null;
  }
}

export async function userAddons(authKey: string): Promise<Addon[]> {
  const result = await call<{ addons: Addon[] }>("addonCollectionGet", {
    authKey,
    type: "user",
    update: false,
  });
  return result?.addons ?? [];
}

export async function setUserAddons(authKey: string, addons: Addon[]): Promise<boolean> {
  const result = await call<{ success?: boolean }>("addonCollectionSet", {
    authKey,
    type: "user",
    addons: addons.map((a) => {
      const raw = a as Record<string, unknown>;
      return {
        transportUrl: a.transportUrl,
        transportName: typeof raw.transportName === "string" ? raw.transportName : "",
        manifest: a.manifest,
        flags: (raw.flags as { official?: boolean; protected?: boolean } | undefined) ?? {
          official: false,
          protected: false,
        },
      };
    }),
  });
  return result != null;
}

export async function getUserAddonsRaw(authKey: string, onUnreachable?: () => void): Promise<Addon[] | null> {
  const body = { authKey, type: "user", update: false };
  const result = await call<{ addons: Addon[] }>("addonCollectionGet", body, onUnreachable);
  if (!result || !Array.isArray(result.addons)) return null;
  return result.addons;
}

export async function setUserAddonsRaw(authKey: string, addons: Addon[]): Promise<boolean> {
  if (addons.length === 0) return false;
  const result = await call<{ success?: boolean }>("addonCollectionSet", {
    authKey,
    type: "user",
    addons,
  });
  return result != null;
}

const STRIP_WORDS = ["movies", "movie", "series", "shows", "show", "tv shows", "tv"];

export function normalizeName(name: string, type: string): string {
  let n = (name ?? "").toLowerCase();
  for (const w of STRIP_WORDS) {
    n = n.replace(new RegExp(`\\b${w}\\b`, "g"), "");
  }
  n = n.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return `${n}::${type ?? ""}`;
}

/** null when the answer is not there, whole, within `timeoutMs`. */
async function fetchJson<T>(url: string, timeoutMs = 8000): Promise<T | null> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ac.signal });
    if (res.status === 429 || res.status >= 500) noteUnanswered();
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    noteUnanswered();
    return null;
  } finally {
    clearTimeout(t);
  }
}

export type DebridKeySet = {
  rdKey?: string;
  tbKey?: string;
  adKey?: string;
  pmKey?: string;
  dlKey?: string;
};

export function torrentioConfigFor(keys: DebridKeySet): string {
  const parts: string[] = [];
  if (keys.tbKey) parts.push(`torbox=${keys.tbKey.trim()}`);
  if (keys.rdKey) parts.push(`realdebrid=${keys.rdKey.trim()}`);
  if (keys.adKey) parts.push(`alldebrid=${keys.adKey.trim()}`);
  if (keys.pmKey) parts.push(`premiumize=${keys.pmKey.trim()}`);
  if (keys.dlKey) parts.push(`debridlink=${keys.dlKey.trim()}`);
  return parts.join("|");
}

export function torrentioBareAddon(): Addon {
  return {
    transportUrl: "https://torrentio.strem.fun/manifest.json",
    manifest: {
      id: "com.stremio.torrentio.bare",
      name: "Torrentio",
      logo: "https://torrentio.strem.fun/images/logo_v1.png",
      resources: ["stream"],
      types: ["movie", "series"],
      idPrefixes: ["tt", "kitsu"],
    },
  };
}

export function torboxAddonFor(tbKey: string): Addon | null {
  const k = tbKey.trim();
  if (!k) return null;
  return {
    transportUrl: `https://stremio.torbox.app/${k}/manifest.json`,
    manifest: {
      id: "app.torbox.stremio",
      name: "TorBox",
      logo: "https://torbox.app/android-chrome-512x512.png",
      resources: ["stream"],
      types: ["movie", "series", "anime"],
      idPrefixes: ["tt", "kitsu", "mal", "tmdb", "anidb", "anilist", "anime-planet"],
    },
  };
}

export function withDebridKeys(addons: Addon[], keys: DebridKeySet): Addon[] {
  const config = torrentioConfigFor(keys);
  const torrentioCount = addons.filter(
    (a) => a.manifest.id === "com.stremio.torrentio.addon",
  ).length;
  return addons.map((a) => {
    if (a.manifest.id !== "com.stremio.torrentio.addon") return a;
    if (torrentioCount > 1) return a;
    if (!/torrentio\.strem\.fun\/manifest\.json$/.test(a.transportUrl)) return a;
    return {
      ...a,
      transportUrl: config
        ? `https://torrentio.strem.fun/${config}/manifest.json`
        : "https://torrentio.strem.fun/manifest.json",
    };
  });
}

/** `onUnreachable`: the address of an addon that nothing is known of, or none:
 *  the account could not be asked which addons it has. */
export async function gatherCatalogAddons(authKey: string | null, onUnreachable?: (addon?: string) => void): Promise<Addon[]> {
  const stremioRaw = (authKey && (await getUserAddonsRaw(authKey, () => onUnreachable?.()))) || [];
  const stremio = filterEnabled(stremioRaw);
  const seen = new Set(stremio.map((a) => a.transportUrl));
  const localOnly = filterEnabled(loadInstalled()).filter((l) => !seen.has(l.transportUrl));
  const localFull = await Promise.all(
    localOnly.map(async (l): Promise<Addon | null> => {
      if (l.manifest?.catalogs?.length) return { manifest: l.manifest, transportUrl: l.transportUrl };
      const manifest = await fetchManifestAt(l.transportUrl).catch(() => l.manifest ?? (onUnreachable?.(l.transportUrl), null));
      return manifest ? { manifest, transportUrl: l.transportUrl } : null;
    }),
  );
  return [...stremio, ...localFull.filter((a): a is Addon => a != null)];
}

const baseUrl = (transportUrl: string) => transportUrl.replace(/\/manifest\.json$/, "");

const NON_CONTENT_TYPES = new Set(["addon_catalog"]);

function requiredCatalogExtras(cat: CatalogDef): Array<{ name: string; value: string }> | null {
  const required = (cat.extra ?? []).filter((e) => e.isRequired);
  const out: Array<{ name: string; value: string }> = [];
  for (const e of required) {
    if (e.name === "search") return null;
    const opt = e.options?.[0];
    if (!opt) return null;
    out.push({ name: e.name, value: opt });
  }
  return out;
}

function catalogRequestUrl(base: string, cat: CatalogDef): string | null {
  const extras = requiredCatalogExtras(cat);
  if (extras === null) return null;
  if (extras.length === 0) return `${base}/catalog/${cat.type}/${cat.id}.json`;
  const parts = extras.map((e) => `${encodeURIComponent(e.name)}=${encodeURIComponent(e.value)}`);
  return `${base}/catalog/${cat.type}/${cat.id}/${parts.join("&")}.json`;
}

/**
 * One row for every catalog of every addon, all asked at once, in the order of
 * the addons. `onPartial` gets what has answered so far, so a slow addon holds
 * back only its own rows; `onLost` names a row whose addon did not answer, the
 * address of an addon whose rows are not known, or "*" when it is not known which
 * addons the account has.
 */
export async function loadAddonRows(
  authKey: string | null,
  opts: { dedup?: boolean; cap?: number; onPartial?: (rows: AddonRow[]) => void; onLost?: (key: string) => void } = {},
): Promise<AddonRow[]> {
  const dedup = opts.dedup ?? true;
  const cap = opts.cap ?? (dedup ? MAX_ROWS : 200);
  const addons = await gatherCatalogAddons(authKey, (addon) => opts.onLost?.(addon ? baseUrl(addon) : "*"));
  const tasks = addons.flatMap((addon) =>
    (addon.manifest.catalogs ?? [])
      .filter((c) => c && c.name && c.type && c.id && !NON_CONTENT_TYPES.has(c.type.toLowerCase()))
      .map(async (cat): Promise<AddonRow | null> => {
        const base = baseUrl(addon.transportUrl);
        const url = catalogRequestUrl(base, cat);
        if (!url) return null;
        const key = `${addon.manifest.id}-${cat.type}-${cat.id}`;
        const json = await fetchJson<{ metas?: Meta[] }>(url);
        if (!json) return opts.onLost?.(key), null;
        if (!Array.isArray(json.metas) || json.metas.length === 0) return null;
        const origin = {
          id: addon.manifest.id,
          name: addon.manifest.name,
          logo: addon.manifest.logo,
          base,
        };
        return {
          key,
          type: cat.type,
          name: cat.name,
          metas: json.metas.map((m) => ({ ...m, addonOrigin: origin })),
          more: { base, type: cat.type, id: cat.id, extras: requiredCatalogExtras(cat) ?? undefined },
        };
      }),
  );
  const results: Array<AddonRow | null> = tasks.map(() => null);
  const soFar = (): AddonRow[] => {
    const seen = new Set<string>();
    return results
      .filter((r): r is AddonRow => {
        if (!r) return false;
        const key = dedup ? normalizeName(r.name, r.type) : r.key;
        return !dedup || (!seen.has(key) && !!seen.add(key));
      })
      .slice(0, cap);
  };
  let waiting: ReturnType<typeof setTimeout> | null = null;
  await Promise.all(
    tasks.map(async (task, i) => {
      results[i] = await task;
      // answers that come together are handed over together
      if (results[i] && opts.onPartial) waiting ??= setTimeout(() => ((waiting = null), opts.onPartial?.(soFar())), 100);
    }),
  );
  if (waiting) clearTimeout(waiting);
  return soFar();
}

export async function fetchAddonMeta(base: string, type: string, id: string): Promise<Meta | null> {
  const json = await fetchJson<{ meta?: Meta }>(`${base}/meta/${type}/${encodeURIComponent(id)}.json`);
  return json?.meta ?? null;
}

export async function fetchAddonCatalogPage(
  base: string,
  type: string,
  id: string,
  skip: number,
  extras?: Array<{ name: string; value: string }>,
): Promise<Meta[]> {
  const parts: string[] = [];
  for (const e of extras ?? []) parts.push(`${encodeURIComponent(e.name)}=${encodeURIComponent(e.value)}`);
  if (skip > 0) parts.push(`skip=${skip}`);
  const seg = parts.length ? `/${parts.join("&")}` : "";
  const json = await fetchJson<{ metas?: Meta[] }>(`${base}/catalog/${type}/${id}${seg}.json`);
  return json?.metas ?? [];
}

const DEFAULT_CATALOG_PAGE_SIZE = 20;

export function createAddonCatalogFetcher(
  cursor: AddonCatalogCursor,
  opts: { initialPageSize?: number; mapMeta?: (meta: Meta) => Meta } = {},
): (page: number) => Promise<Meta[]> {
  let pageSize = opts.initialPageSize && opts.initialPageSize > 0 ? opts.initialPageSize : null;
  return async (page: number): Promise<Meta[]> => {
    const step = pageSize ?? DEFAULT_CATALOG_PAGE_SIZE;
    const skip = page <= 1 ? 0 : (page - 1) * step;
    const metas = await fetchAddonCatalogPage(cursor.base, cursor.type, cursor.id, skip, cursor.extras);
    if (metas.length > 0 && pageSize == null) pageSize = metas.length;
    return opts.mapMeta ? metas.map(opts.mapMeta) : metas;
  };
}

const TMDB_PROVIDER_ID_PATTERNS: RegExp[] = [
  /^com\.aio\.metadata$/i,
  /tmdb/i,
  /^com\.stremio\.streaming-catalogs$/i,
];

export function hasTmdbProviderAddon(addons: Addon[]): boolean {
  return addons.some((a) => {
    const id = a.manifest?.id ?? "";
    const name = a.manifest?.name ?? "";
    return TMDB_PROVIDER_ID_PATTERNS.some((re) => re.test(id) || re.test(name));
  });
}
