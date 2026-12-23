/** The last banner, kept on disk with its pictures, so the next start draws it
 *  before the network answers. */
import { savePicture } from "@/lib/image-cache";
import { bannerSize, tmdbSized, windowPixels } from "@/lib/image-cache/tmdb-size";
import { tmdbLogo } from "@/lib/providers/tmdb";
import { effectiveTmdbLanguage } from "@/lib/providers/tmdb/tmdb-client";
import type { Settings } from "@/lib/settings";
import type { Slide } from "./hero-slides";

const PREFIX = "harbor.home.hero.v1";
/** This many slides with their pictures on disk make a banner worth keeping. */
const ENOUGH = 4;
/** Titles older than this are not "recent" any more, whatever the banner says. */
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** What a saved banner belongs to: change any of it and the banner is another. */
export function heroCacheKey(s: Settings): string {
  return [PREFIX, effectiveTmdbLanguage(), s.homeMode, s.tmdbKey ? "t" : "-", s.hideContent.anime ? "-" : "a"].join(":");
}

export function readHero(key: string): Slide[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "null") as { at: number; slides: Slide[] } | null;
    if (!data || Date.now() - data.at > MAX_AGE_MS || !Array.isArray(data.slides)) return [];
    return data.slides.filter((s) => s?.meta?.id && s.meta.name && s.meta.background && s.rank);
  } catch {
    return [];
  }
}

function write(key: string, slides: Slide[]): void {
  const numbered = slides.map((s, i) => ({ ...s, rank: { ...s.rank, position: i + 1 } }));
  try {
    localStorage.setItem(key, JSON.stringify({ at: Date.now(), slides: numbered }));
  } catch {
    /* no room: the next start asks the network */
  }
}

/** The address the banner draws for this picture in this window. */
export function bannerPicture(url: string, fullQuality: boolean): string {
  return tmdbSized(url, bannerSize(windowPixels(), fullQuality));
}

/**
 * Puts the slides' pictures and logos on disk, one slide after the other, and
 * then the list itself. The banner saved before stays until there are enough
 * new ones to replace it. Returns the way to stop.
 */
export function saveHero(key: string, slides: Slide[], settings: Settings): () => void {
  let stopped = false;
  void (async () => {
    const kept: Slide[] = [];
    for (const s of slides) {
      if (stopped) return;
      const { background, id } = s.meta;
      if (!background || !(await savePicture(bannerPicture(background, settings.heroFullQuality)))) continue;
      const logo =
        s.meta.logo ??
        (id.startsWith("tmdb:") ? await tmdbLogo(settings.tmdbKey, id, s.meta.originalLanguage).catch(() => undefined) : undefined);
      if (logo) await savePicture(logo);
      if (stopped) return;
      kept.push(logo ? { ...s, meta: { ...s.meta, logo } } : { ...s, noLogo: true });
      if (kept.length >= Math.min(ENOUGH, slides.length)) write(key, kept);
    }
  })();
  return () => {
    stopped = true;
  };
}
