import { useEffect, useMemo, useState } from "react";
import type { Meta } from "@/lib/cinemeta";
import type { Settings } from "@/lib/settings";
import { heroCacheKey, readHero, saveHero } from "../hero-cache";
import { hasTitles, interleaveHero, isRecent, launchOrder, looksAnime, type HeroMix } from "../hero-mix";
import type { Slide } from "../hero-slides";
import { HERO_REFRESH_MS, watchHeroMix } from "../hero-watch";
import type { HomeRow } from "../home-types";

const HERO_COUNT = 8;

type Sources = {
  /** titles the home rows suggest for the banner */
  pool: Meta[];
  rows: HomeRow[];
  animeRows: HomeRow[];
  /** the row the user picked as the banner's source, if any */
  sourceRow: HomeRow | null;
};

/**
 * The banner's slides: the ones saved last time at once, then a fresh mix.
 * Alternates film/series and anime, only titles from the last two years, each
 * with a picture and a synopsis; rebuilt every few hours.
 *
 * `key` changes when the banner becomes another one (language, hidden anime…)
 * and nothing of the old one may stay.
 */
export function useHomeHero(settings: Settings, { pool, rows, animeRows, sourceRow }: Sources): { key: string; slides: Slide[] } {
  const { tmdbKey, geminiKey } = settings;
  const hideAnime = settings.hideContent.anime;
  const key = heroCacheKey(settings);
  const saved = useMemo(() => readHero(key), [key]);
  const [got, setGot] = useState<{ key: string; mix: HeroMix } | null>(null);
  const mix = got?.key === key ? got.mix : null;

  useEffect(() => {
    let stop = () => {};
    const load = () => {
      stop();
      stop = watchHeroMix(tmdbKey, !hideAnime, geminiKey, (next) =>
        setGot((prev) =>
          // a refresh that failed, or is only a first look, keeps the banner showing
          prev?.key === key && prev.mix.done && hasTitles(prev.mix) && (!next.done || !hasTitles(next))
            ? prev
            : { key, mix: next },
        ),
      );
    };
    load();
    const timer = window.setInterval(load, HERO_REFRESH_MS);
    return () => {
      stop();
      window.clearInterval(timer);
    };
  }, [key, tmdbKey, hideAnime, geminiKey]);

  const mixed = useMemo<Meta[]>(() => {
    // With a TMDB key the banner comes from its lists, as soon as one is here.
    if (tmdbKey && !mix) return [];
    let general = mix?.general ?? [];
    let anime = mix?.anime ?? [];
    if (tmdbKey && !mix?.done) return interleaveHero(general, anime, HERO_COUNT);
    const complete = (m: Meta) => !!m.background && !!m.description?.trim() && isRecent(m);
    if (general.length < 2) {
      // no TMDB key (or it failed): use what the home rows already loaded
      const loaded = [...pool, ...rows.flatMap((r) => r.metas.slice(0, 20))];
      general = launchOrder(loaded.filter((m) => complete(m) && !looksAnime(m)));
    }
    if (anime.length < 1 && !hideAnime) {
      anime = launchOrder(animeRows.flatMap((r) => r.metas.slice(0, 30)).filter(complete));
    }
    return interleaveHero(general, anime, HERO_COUNT);
  }, [mix, pool, rows, animeRows, hideAnime, tmdbKey]);

  const fresh = useMemo<Slide[]>(() => {
    if (mixed.length >= 2 || (mixed.length === 1 && !mix?.done)) {
      return mixed.map((m, i) => ({
        meta: m,
        rank: { label: looksAnime(m) || /^(kitsu|mal):/.test(m.id) ? "Anime" : m.type === "series" ? "TV" : "Movies", position: i + 1 },
      }));
    }
    if (tmdbKey && !mix?.done) return [];
    const from = (
      sourceRow
        ? [
            ...sourceRow.metas.filter((m) => m.background),
            ...sourceRow.metas.filter((m) => !m.background && m.poster),
          ]
        : pool
    ).filter((m) => typeof m.id === "string");
    const seen = new Set<string>();
    const out: Slide[] = [];
    for (const m of from) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      out.push({ meta: m, rank: { label: m.type === "series" ? "TV" : "Movies", position: out.length + 1 } });
      if (out.length >= 4) break;
    }
    return out;
  }, [pool, sourceRow, mixed, tmdbKey, mix?.done]);

  // Until the new banner is complete the saved one is the better one, and it
  // stays when TMDB's lists cannot be had.
  const failed = !!tmdbKey && !hasTitles(mix);
  const final = !!mix?.done && fresh.length > 0 && !(failed && saved.length > 0);
  const slides = saved.length > 0 && !final ? saved : fresh;

  useEffect(() => {
    if (!final) return;
    let stop = () => {};
    // the pictures on screen come first
    const timer = window.setTimeout(() => {
      stop = saveHero(key, fresh, settings);
    }, 1500);
    return () => {
      window.clearTimeout(timer);
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [final, fresh, key]);

  return { key, slides };
}
