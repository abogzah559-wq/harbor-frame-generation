import { useEffect, useMemo, useState } from "react";
import { hasBackdrop, useBannerTitles } from "@/lib/anime-art";
import { useToldInArabic } from "@/lib/arabic-meta";
import type { Meta } from "@/lib/cinemeta";
import type { Settings } from "@/lib/settings";
import { heroCacheKey, readHero, saveHero } from "../hero-cache";
import { hasTitles, interleaveHero, isRecent, launchOrder, looksAnime, wantsArabic, type HeroMix } from "../hero-mix";
import type { Slide } from "../hero-slides";
import { HERO_REFRESH_MS, watchHeroMix } from "../hero-watch";
import type { HomeRow } from "../home-types";

const HERO_COUNT = 8;
/** Asked for on top of that, for those whose story cannot be had in Arabic. */
const SPARE = 6;
/** Slides when home has nothing recent. */
const FEW = 4;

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
 * with a picture and its story in Arabic; rebuilt every few hours.
 *
 * `key` changes when the banner becomes another one (language, hidden anime…)
 * and nothing of the old one may stay.
 */
export function useHomeHero(settings: Settings, { pool, rows, animeRows, sourceRow }: Sources): { key: string; slides: Slide[] } {
  const { tmdbKey } = settings;
  const hideAnime = settings.hideContent.anime;
  const key = heroCacheKey(settings);
  const saved = useMemo(() => readHero(key), [key]);
  const [got, setGot] = useState<{ key: string; mix: HeroMix } | null>(null);
  const mix = got?.key === key ? got.mix : null;

  useEffect(() => {
    let stop = () => {};
    const load = () => {
      stop();
      stop = watchHeroMix(tmdbKey, !hideAnime, (next) =>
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
  }, [key, tmdbKey, hideAnime]);

  const wanted = useMemo<Meta[]>(() => {
    // With a TMDB key the banner comes from its lists, as soon as one is here.
    if (tmdbKey && !mix) return [];
    let general = mix?.general ?? [];
    let anime = mix?.anime ?? [];
    if (tmdbKey && !mix?.done) return interleaveHero(general, anime, HERO_COUNT);
    const complete = (m: Meta) => hasBackdrop(m) && !!m.description?.trim() && isRecent(m);
    if (general.length < 2) {
      // no TMDB key (or it failed): use what the home rows already loaded
      const loaded = [...pool, ...rows.flatMap((r) => r.metas.slice(0, 20))];
      general = launchOrder(loaded.filter((m) => complete(m) && !looksAnime(m)));
    }
    if (anime.length < 1 && !hideAnime) {
      anime = launchOrder(animeRows.flatMap((r) => r.metas.slice(0, 30)).filter(complete));
    }
    const mixed = interleaveHero(general, anime, HERO_COUNT + SPARE);
    if (mixed.length >= 2) return mixed;
    // Nothing recent: the row picked for the banner, or whatever home has.
    const from = sourceRow
      ? [...sourceRow.metas.filter(hasBackdrop), ...sourceRow.metas.filter((m) => !hasBackdrop(m) && m.poster)]
      : pool;
    return [...new Map(from.filter((m) => typeof m.id === "string").map((m) => [m.id, m])).values()].slice(0, FEW);
  }, [mix, pool, rows, animeRows, hideAnime, tmdbKey, sourceRow]);

  // A title enters once its story is there in Arabic.
  const { told: allTold, waiting } = useToldInArabic(wanted, wantsArabic());
  const pictured = useBannerTitles(allTold, HERO_COUNT);
  const told = pictured.length >= 2 ? pictured : allTold;
  const fresh = useMemo<Slide[]>(() => {
    const ready = !wantsArabic() || (!waiting && told.length === 0) ? wanted : told;
    if (waiting && ready.length < Math.min(2, wanted.length)) return [];
    return ready.slice(0, HERO_COUNT).map((m) => {
      // Its place is one among all films or all series, not among the anime.
      const position = mix?.places?.get(m.id);
      const anime = !position && (looksAnime(m) || /^(kitsu|mal):/.test(m.id));
      return { meta: m, rank: { label: anime ? "Anime" : m.type === "series" ? "TV" : "Movies", position } };
    });
  }, [wanted, told, waiting, mix]);

  // Until the new banner is complete the saved one is the better one, and it
  // stays when TMDB's lists cannot be had.
  const failed = !!tmdbKey && !hasTitles(mix);
  const final = !!mix?.done && !waiting && fresh.length > 0 && !(failed && saved.length > 0);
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
