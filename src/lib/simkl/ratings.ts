import { lookUpInTurn } from "@/lib/card-lookups";
import { useEffect, useState } from "react";
import { line, NOW } from "@/lib/image-cache/line";
import { kept } from "@/lib/kept-answers";
import { simklRequest } from "./client";
import type { SimklIds, SimklTarget } from "./types";
import { updateCachedRatingByTarget, getCachedRatingByTarget } from "./activities";

export { getCachedRatingByTarget };

interface SimklSearchIdItem {
  type?: string;
  ids?: { simkl?: number };
  ratings?: { simkl?: { rating?: number } };
}

interface SimklDetailResponse {
  ratings?: { simkl?: { rating?: number } };
}

function detailPathFor(type: string | undefined, simklId: number): string {
  return type === "movie"
    ? `/movies/${simklId}`
    : type === "anime"
      ? `/anime/${simklId}`
      : `/tv/${simklId}`;
}

/** What the site's viewers give a title. `question`: `imdb=tt0903747`, `mal=21`, or
 *  `simkl=…`, its own number of an anime. Rejects when it could not be asked. */
async function askScore(question: string): Promise<number | null> {
  const get = <T,>(path: string) => simklRequest<T>(path, { method: "GET", authed: false });
  let path = `/anime/${question.replace("simkl=", "")}`;
  if (!question.startsWith("simkl=")) {
    const [item] = (await get<SimklSearchIdItem[] | null>(`/search/id?${question}`)) ?? [];
    const direct = item?.ratings?.simkl?.rating;
    if (direct != null || item?.ids?.simkl == null) return direct ?? null;
    path = detailPathFor(item.type, item.ids.simkl);
  }
  return (await get<SimklDetailResponse>(path)).ratings?.simkl?.rating ?? null;
}

/** Those of the titles seen since the start. */
const scores = new Map<string, number | null>();
const asking = line(4);

/** Kept on this machine. The cards ask a few at a time. */
async function scoreOf(question: string, forCard: boolean): Promise<number | null> {
  const ask = async () => ({ score: await askScore(question) });
  const answer = await kept(`simkl-score/${question}`, forCard ? () => asking.run(ask, () => NOW) : ask).catch(() => null);
  scores.set(question, answer?.score ?? null);
  return answer?.score ?? null;
}

function useScore(question: string | null, forCard: boolean): { score: number | null; loading: boolean } {
  const [, setCount] = useState(0);
  const known = !question || scores.has(question);
  useEffect(() => {
    if (!question || known) return;
    let alive = true;
    const ask = () => void scoreOf(question, forCard).then(() => alive && setCount((n) => n + 1));
    const forget = forCard ? lookUpInTurn(ask) : void ask();
    return () => {
      alive = false;
      forget?.();
    };
  }, [question, known, forCard]);
  return { score: question ? (scores.get(question) ?? null) : null, loading: !known };
}

export function useSimklCommunityRating(imdbId: string | null): { rating: number | null; loading: boolean } {
  const { score, loading } = useScore(imdbId && `imdb=${encodeURIComponent(imdbId)}`, false);
  return { rating: score, loading };
}

export function useSimklCardScores(imdbId: string | undefined): { score: number | null; loading: boolean } {
  return useScore(imdbId ? `imdb=${encodeURIComponent(imdbId)}` : null, true);
}

export function useSimklCardScoresByAnimeId(animeId: string | undefined): { score: number | null; loading: boolean } {
  const [, site, id] = animeId?.match(/^(simkl|mal|kitsu|anidb|anilist):(\d+)$/) ?? [];
  return useScore(site ? `${site}=${id}` : null, true);
}

function getRatingPayload(target: SimklTarget): { key: string; ids: SimklIds } {
  const isMovie = target.kind === "movie";
  const isAnime = target.kind === "anime" || target.kind === "anime-episode";

  const ids =
    target.kind === "episode"
      ? target.show.ids
      : target.kind === "anime-episode"
        ? target.anime.ids
        : target.ids;

  const key = isMovie ? "movies" : isAnime ? "anime" : "shows";
  return { key, ids };
}

export async function addSimklRating(target: SimklTarget, rating: number): Promise<boolean> {
  const { key, ids } = getRatingPayload(target);
  try {
    await simklRequest("/sync/ratings", {
      method: "POST",
      body: { [key]: [{ rating, ids }] },
    });
    updateCachedRatingByTarget(target, rating);
    return true;
  } catch (e) {
    console.error("Failed to add SIMKL rating", e);
    return false;
  }
}

export async function removeSimklRating(target: SimklTarget): Promise<boolean> {
  const { key, ids } = getRatingPayload(target);
  try {
    await simklRequest("/sync/ratings/remove", {
      method: "POST",
      body: { [key]: [{ ids }] },
    });
    updateCachedRatingByTarget(target, null);
    return true;
  } catch (e) {
    console.error("Failed to remove SIMKL rating", e);
    return false;
  }
}
