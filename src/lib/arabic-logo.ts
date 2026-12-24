/**
 * The Arabic logo of a title. A name that is shown large is its Arabic logo or
 * its Arabic name in the app's own letters (components/title-plate.tsx), never a
 * logo in English, Japanese or Chinese. Few titles have one, so both answers
 * are kept on disk and the plate knows at once which of the two it is.
 */
import { useEffect, useState } from "react";
import { imdbIdOf } from "@/lib/arabic-meta";
import { narrowMediaType, type Meta } from "@/lib/cinemeta";
import { ask, IMG } from "@/lib/providers/tmdb/tmdb-client";
import { tmdbIdFromImdb } from "@/lib/providers/tmdb/tmdb-imdb-resolve";
import { useSettings } from "@/lib/settings";
import { whenIdle } from "@/lib/when-idle";

/** f: the logo's file, "" when the title has none. */
type Entry = { f: string; at: number };

const STORE_KEY = "harbor.ar-logo.v1";
const MAX_ENTRIES = 3000;
const DAY = 24 * 60 * 60 * 1000;
/** Logos are added to TMDB now and then: titles without one are asked about again. */
const TTL_NONE = 14 * DAY;
const TTL_FOUND = 90 * DAY;

let kept: Map<string, Entry> | null = null;
let saving = false;
const asking = new Map<string, Promise<string | null | undefined>>();

function load(): Map<string, Entry> {
  if (kept) return kept;
  try {
    kept = new Map(Object.entries(JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}") as Record<string, Entry>));
  } catch {
    kept = new Map();
  }
  return kept;
}

function keep(id: string, file: string): void {
  load().set(id, { f: file, at: Date.now() });
  if (saving) return;
  saving = true;
  window.setTimeout(
    () =>
      whenIdle(() => {
        saving = false;
        const newest = [...load()].sort((a, b) => b[1].at - a[1].at).slice(0, MAX_ENTRIES);
        try {
          localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(newest)));
        } catch {
          /* storage full: known until Harbor closes */
        }
      }),
    1500,
  );
}

const address = (file: string): string | null => (file ? `${IMG}/w500${file}` : null);
const idOf = (meta: Meta) => `${meta.type}:${meta.id}`;

/** What is known now: null for a title without one, undefined before it was looked up. */
export function arabicLogoNow(meta: Meta): string | null | undefined {
  const e = load().get(idOf(meta));
  return e && address(e.f);
}

type Logo = { file_path?: string; iso_639_1?: string | null; vote_average?: number; aspect_ratio?: number };

/** The best Arabic one, a drawing with a clear ground before a photograph. */
export function pickArabicLogo(logos: Logo[] | undefined): string {
  const clear = (l: Logo) => (/\.(png|svg)$/i.test(l.file_path!) ? 1 : 0);
  const best = (logos ?? [])
    .filter((l) => l.file_path && l.iso_639_1 === "ar")
    .sort((a, b) => clear(b) - clear(a) || (b.vote_average ?? 0) - (a.vote_average ?? 0))[0];
  return best?.file_path?.replace(/\.svg$/i, ".png") ?? "";
}

/** null: it has none. undefined: nobody could be asked. */
export function findArabicLogo(key: string, meta: Meta): Promise<string | null | undefined> {
  const id = idOf(meta);
  const known = load().get(id);
  if (known && Date.now() - known.at < (known.f ? TTL_FOUND : TTL_NONE)) return Promise.resolve(address(known.f));
  if (!key) return Promise.resolve(known ? address(known.f) : null);
  let job = asking.get(id);
  if (!job) {
    job = (async () => {
      const own = meta.id.match(/^tmdb:(movie|tv):\d+/)?.[0];
      const imdb = own ? null : await imdbIdOf(meta.id);
      const tmdb = own ?? (imdb && (await tmdbIdFromImdb(key, imdb, narrowMediaType(meta.type)).catch(() => null)));
      const [, kind, n] = tmdb?.split(":") ?? [];
      if (!n) return null;
      const found = await ask<{ logos?: Logo[] }>(key, `${kind}/${n}/images`, { include_image_language: "ar" });
      if (!found) return undefined;
      const file = pickArabicLogo(found.logos);
      keep(id, file);
      return address(file);
    })()
      .catch(() => undefined)
      .finally(() => asking.delete(id));
    asking.set(id, job);
  }
  return job;
}

/** undefined while it is being looked up. */
export function useArabicLogo(meta: Meta): string | null | undefined {
  const key = useSettings().settings.tmdbKey;
  const id = idOf(meta);
  const [found, setFound] = useState<{ id: string; logo: string | null } | null>(null);
  useEffect(() => {
    let alive = true;
    void findArabicLogo(key, meta).then((logo) => alive && setFound({ id, logo: logo ?? null }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, key]);
  // The one the first look found stays; a later one is for the next time.
  const [first, setFirst] = useState<{ id: string; logo: string | null | undefined }>(() => ({ id, logo: arabicLogoNow(meta) }));
  if (first.id !== id) setFirst({ id, logo: arabicLogoNow(meta) });
  const now = first.id === id ? first.logo : arabicLogoNow(meta);
  return now !== undefined ? now : found?.id === id ? found.logo : undefined;
}
