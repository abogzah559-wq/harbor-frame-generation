/**
 * A title's page is made ready while the mouse rests on its card: when it is
 * clicked, what the page shows first is already here. Only what a page asks for
 * anyway, kept like its answers (`kept-answers`), one title at a time.
 */
import { useEffect, useRef } from "react";
import { findArabicLogo } from "@/lib/arabic-logo";
import { isAddonNativeMeta, narrowMediaType, titleMeta, type Meta } from "@/lib/cinemeta";
import { isPlaying, openPicture } from "@/lib/image-cache";
import { bannerSize, tmdbSized, windowPixels } from "@/lib/image-cache/tmdb-size";
import { animeKitsuMeta } from "@/lib/providers/anime-kitsu-addon";
import { imdbToKitsu, tmdbTvToKitsu } from "@/lib/providers/anime-mapping";
import { aniZipByKitsu } from "@/lib/providers/anizip";
import { kitsuAnime, kitsuEpisodes, parseKitsuId } from "@/lib/providers/kitsu";
import { tmdbDetails, tmdbSeasonEpisodes } from "@/lib/providers/tmdb";
import { getLastSeason } from "@/lib/last-season";
import { storedSettings } from "@/lib/settings/load";
import { chooseHeroArt } from "@/lib/hero-art";
import { useView } from "@/lib/view";

/** A mouse that only passes over a card does not rest this long on it. */
const REST_MS = 110;
/** A banner that is only gone past is not waited for. */
const BANNER_MS = 1200;
/** A title is not made ready again before this. */
const AGAIN_MS = 30 * 60 * 1000;
/** The Rust side and the services are not kept busy with more. */
const AT_ONCE = 2;

const done = new Map<string, number>();
let timer = 0;
let resting: string | null = null;
let busy = 0;

async function anime(kitsu: number): Promise<void> {
  await Promise.all([kitsuAnime(kitsu), kitsuEpisodes(kitsu, 100), animeKitsuMeta(`kitsu:${kitsu}`), aniZipByKitsu(kitsu)]);
}

/** An anime chooses its picture among other ones. */
const animated = (genres: string[] | undefined) => genres?.some((g) => /anim|متحرك|كرتون|أنمي/i.test(g));

async function filmOrShow(meta: Meta): Promise<void> {
  const { tmdbKey } = storedSettings();
  const type = narrowMediaType(meta.type);
  const imdb = meta.id.startsWith("tt") ? meta.id : null;
  const tv = Number(meta.id.match(/^tmdb:tv:(\d+)/)?.[1]) || null;
  const isAnime = tv ? tmdbTvToKitsu(tv) : imdb ? imdbToKitsu(imdb) : Promise.resolve(null);
  const [detail, full] = await Promise.all([tmdbKey ? tmdbDetails(tmdbKey, meta) : null, imdb ? titleMeta(type, imdb) : null]);
  const known = detail ?? full;
  const kitsu = known && !animated(known.genres) ? null : await isAnime;
  if (kitsu) return anime(kitsu);
  const backdrop = await chooseHeroArt(meta.id, [detail?.backdrop ?? full?.background, meta.background], known ? (detail?.title ?? full!.name) : meta.name, !!known);
  await Promise.all([
    isAnime,
    detail && type === "series" && detail.seasons.length > 0
      ? tmdbSeasonEpisodes(tmdbKey, detail.id, getLastSeason(meta.id) ?? 1)
      : null,
    backdrop && openPicture(tmdbSized(backdrop, bannerSize(windowPixels(), true)), { urgent: true }).then((p) => p.release()),
  ]);
}

/** Makes the page of a title ready, unless that has been done. */
export function makeReady(meta: Meta): void {
  const at = done.get(meta.id);
  if (busy >= AT_ONCE || isPlaying() || (at && Date.now() - at < AGAIN_MS)) return;
  if (isAddonNativeMeta(meta) || meta.id.startsWith("simkl:")) return;
  done.set(meta.id, Date.now());
  busy++;
  void import("@/views/detail");
  // Large, a name is its Arabic logo if there is one: the plate waits to know that.
  void findArabicLogo(storedSettings().tmdbKey, meta)
    .then((logo) => (logo ? openPicture(logo, { urgent: true }).then((p) => p.release()) : undefined))
    .catch(() => {});
  const kitsu = parseKitsuId(meta.id);
  (kitsu ? anime(kitsu) : filmOrShow(meta))
    // The page asks again, and says so when it cannot be had.
    .catch(() => done.delete(meta.id))
    .finally(() => busy--);
}

/** The mouse, or the keyboard, is on the card of a title. */
export function cardEnter(meta: Meta): void {
  if (resting === meta.id) return;
  window.clearTimeout(timer);
  resting = meta.id;
  timer = window.setTimeout(() => makeReady(meta), REST_MS);
}

export function cardLeave(): void {
  window.clearTimeout(timer);
  resting = null;
}

/** The title that a banner shows: it is what is opened from there. Not while another
 *  page is over the banner's: the line is that page's then. */
export function useReady(meta: Meta | null | undefined, shown = true): void {
  const latest = useRef(meta);
  latest.current = meta;
  const { topKind } = useView();
  const own = useRef(topKind);
  const id = shown && topKind === own.current ? meta?.id : undefined;
  useEffect(() => {
    if (!id) return;
    const wait = window.setTimeout(() => latest.current && makeReady(latest.current), BANNER_MS);
    return () => window.clearTimeout(wait);
  }, [id]);
}
