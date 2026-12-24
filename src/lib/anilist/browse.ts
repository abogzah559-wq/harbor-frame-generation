import type { Meta } from "@/lib/cinemeta";
import { gathered } from "@/lib/gather";
import { anilistRequest } from "./client";
import { anilistMediaToMeta } from "./to-meta";
import type { AnilistMedia } from "./types";

const FIELDS = `id
  idMal
  title { romaji english native userPreferred }
  coverImage { extraLarge large medium }
  bannerImage
  format
  episodes
  averageScore
  seasonYear`;

const BROWSE_QUERY = `query ($page: Int, $perPage: Int, $sort: [MediaSort], $isAdult: Boolean) {
  Page(page: $page, perPage: $perPage) {
    media(type: ANIME, sort: $sort, isAdult: $isAdult) { ${FIELDS} }
  }
}`;

type BrowseResponse = { Page: { media: AnilistMedia[] } | null };

async function fetchAnilistBrowse(sort: string, count: number): Promise<Meta[]> {
  const perPage = Math.min(50, count);
  const pages = Math.ceil(count / perPage);
  const responses = await Promise.all(
    Array.from({ length: pages }, (_, i) =>
      anilistRequest<BrowseResponse>(
        BROWSE_QUERY,
        { page: i + 1, perPage, sort: [sort], isAdult: false },
        undefined,
        true,
        "later",
      ).catch(() => null),
    ),
  );
  const out: Meta[] = [];
  const seen = new Set<string>();
  for (const data of responses) {
    for (const m of data?.Page?.media ?? []) {
      const meta = anilistMediaToMeta(m);
      if (!meta || seen.has(meta.id)) continue;
      seen.add(meta.id);
      out.push(meta);
    }
  }
  return out.slice(0, count);
}

const BY_IDS_QUERY = `query ($ids: [Int]) {
  Page(perPage: 50) {
    media(id_in: $ids, type: ANIME, isAdult: false) { ${FIELDS} description(asHtml: false) }
  }
}`;

/** Up to 50 anime. Rejects when AniList cannot be asked. */
export async function fetchAnilistByIds(ids: number[]): Promise<AnilistMedia[]> {
  const data = await anilistRequest<BrowseResponse>(BY_IDS_QUERY, { ids }, undefined, true);
  return data.Page?.media ?? [];
}

const PICTURES_QUERY = `query ($ids: [Int]) {
  Page(perPage: 50) {
    media(id_in: $ids, type: ANIME) {
      id
      coverImage { extraLarge }
      bannerImage
    }
  }
}`;

type PicturesResponse = { Page: { media: Array<Pick<AnilistMedia, "id" | "coverImage" | "bannerImage">> } | null };

/** Cards come on the screen one after another: they share one question. */
const GATHER_MS = 250;

/** The cover and the banner of an anime. Rejects when AniList cannot be asked. */
export const anilistPictures = gathered<number, { cover?: string; banner?: string }>(async (ids) => {
  const data = await anilistRequest<PicturesResponse>(PICTURES_QUERY, { ids }, undefined, true, "later");
  return new Map(
    (data.Page?.media ?? []).map((m) => [m.id, { cover: m.coverImage?.extraLarge ?? undefined, banner: m.bannerImage ?? undefined }]),
  );
}, 50, GATHER_MS);

export function fetchAnilistTopAnime(count = 100): Promise<Meta[]> {
  return fetchAnilistBrowse("SCORE_DESC", count);
}

export function fetchAnilistTrendingAnime(count = 40): Promise<Meta[]> {
  return fetchAnilistBrowse("TRENDING_DESC", count);
}
