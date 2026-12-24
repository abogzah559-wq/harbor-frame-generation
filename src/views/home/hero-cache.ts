/** The last banner, kept on disk with its pictures, so the next start draws it
 *  before the network answers. */
import { hasBackdrop, titleBackdrop } from "@/lib/anime-art";
import { findArabicLogo } from "@/lib/arabic-logo";
import { hasArabic } from "@/lib/arabic-meta";
import { savePicture } from "@/lib/image-cache";
import { bannerSize, tmdbSized, windowPixels } from "@/lib/image-cache/tmdb-size";
import { effectiveTmdbLanguage } from "@/lib/providers/tmdb/tmdb-client";
import type { Settings } from "@/lib/settings";
import { wantsArabic } from "./hero-mix";
import type { Slide } from "./hero-slides";

const PREFIX = "harbor.home.hero.v2";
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
    const slides = data.slides
      .filter((s) => s?.meta?.id && s.meta.name && hasBackdrop(s.meta) && s.rank)
      // A place in this week's list is only true in that week.
      .map((s) => ({ ...s, rank: { label: s.rank.label } }));
    return wantsArabic() ? slides.filter((s) => hasArabic(s.meta.description)) : slides;
  } catch {
    return [];
  }
}

function write(key: string, slides: Slide[]): void {
  try {
    localStorage.setItem(key, JSON.stringify({ at: Date.now(), slides }));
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
      const background = await titleBackdrop(s.meta);
      if (!background || !(await savePicture(bannerPicture(background, settings.heroFullQuality)))) continue;
      const logo = await findArabicLogo(settings.tmdbKey, s.meta);
      if (logo) await savePicture(logo);
      if (stopped) return;
      kept.push(s);
      if (kept.length >= Math.min(ENOUGH, slides.length)) write(key, kept);
    }
  })();
  return () => {
    stopped = true;
  };
}
