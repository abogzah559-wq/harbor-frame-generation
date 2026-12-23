/** Keeps the home banner's mix for as long as Harbor is open. */
import { effectiveTmdbLanguage } from "@/lib/providers/tmdb/tmdb-client";
import { buildHeroMix, hasTitles, type HeroMix } from "./hero-mix";

/** The banner's list is rebuilt this often while Harbor stays open. */
export const HERO_REFRESH_MS = 6 * 60 * 60 * 1000;
/** A mix without titles is asked for again after this long, then after twice as
 *  long, up to the limit; and at once when the network is back. */
const RETRY_MS = 15_000;
const RETRY_MAX_MS = 5 * 60 * 1000;

type Build = {
  at: number;
  latest: HeroMix | null;
  subs: Set<(mix: HeroMix) => void>;
  /** when the last attempt began */
  tried: number;
  /** the attempt the titles come from */
  from: object | null;
};
const builds = new Map<string, Build>();

function attempt(build: Build, run: (publish: (mix: HeroMix) => void) => Promise<void>): void {
  if (hasTitles(build.latest) || Date.now() - build.tried < 1000) return;
  build.tried = Date.now();
  const me = {};
  const publish = (mix: HeroMix) => {
    if (hasTitles(mix)) build.from ??= me;
    // An earlier attempt can still be under way: the first one to find titles
    // makes the banner, the other is not listened to any more.
    if (build.from && build.from !== me) return;
    build.latest = mix;
    for (const s of [...build.subs]) s(mix);
  };
  void run(publish).catch(() => publish({ general: [], anime: [], ...build.latest, done: true }));
}

/**
 * Calls back with the mix now and whenever it improves; returns the way to stop.
 * Built once and reused (coming back home keeps the same banner) until it is
 * HERO_REFRESH_MS old; then the next call builds a fresh one.
 */
export function watchHeroMix(
  key: string | undefined,
  withAnime: boolean,
  geminiKey: string,
  onMix: (mix: HeroMix) => void,
): () => void {
  if (!key) {
    onMix({ general: [], anime: [], done: true });
    return () => {};
  }
  const k = `${key}|${withAnime}|${geminiKey ? 1 : 0}|${effectiveTmdbLanguage()}`;
  let build = builds.get(k);
  if (!build || Date.now() - build.at >= HERO_REFRESH_MS) {
    build = { at: Date.now(), latest: null, subs: new Set(), tried: 0, from: null };
    builds.set(k, build);
  }
  const mine = build;
  mine.subs.add(onMix);
  if (mine.latest) onMix(mine.latest);
  const again = () => attempt(mine, (publish) => buildHeroMix(key, withAnime, geminiKey, publish));
  again();

  let wait = RETRY_MS;
  let timer = 0;
  const later = () => {
    timer = window.setTimeout(() => {
      if (hasTitles(mine.latest)) return;
      again();
      wait = Math.min(wait * 2, RETRY_MAX_MS);
      later();
    }, wait);
  };
  later();
  window.addEventListener("online", again);
  return () => {
    mine.subs.delete(onMix);
    window.clearTimeout(timer);
    window.removeEventListener("online", again);
  };
}
