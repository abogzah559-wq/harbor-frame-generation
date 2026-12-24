import { anilistRequest } from "@/lib/anilist/client";
import { personInArabic } from "@/lib/anime-names";
import type { Meta } from "@/lib/cinemeta";
import { cleanStory } from "@/lib/clean-story";
import { t } from "@/lib/i18n";
import { emptyDetail, type AnimeDetailResult } from "@/lib/providers/anime-detail-base";
import { mergeAniZipEpisodes } from "@/lib/providers/anime-episode-build";
import { franchiseOfAnilist } from "@/lib/providers/anime-franchise";
import { kitsuToAnilist } from "@/lib/providers/anime-mapping";
import { aniZipByAnilist } from "@/lib/providers/anizip";
import type { KitsuEpisode } from "@/lib/providers/kitsu";
import type { CastEntry } from "@/lib/providers/tmdb";

const CAST = `characters(perPage: 25, sort: [ROLE, RELEVANCE]) { edges {
  role
  node { id name { full } image { large } }
  voiceActors(language: JAPANESE) { name { full } }
} }`;
const CAST_QUERY = `query ($id: Int) { Media(id: $id, type: ANIME) { ${CAST} } }`;
const DETAIL_QUERY = `query ($id: Int) {
  Media(id: $id, type: ANIME) {
    format episodes duration averageScore genres description(asHtml: false)
    title { english romaji }
    coverImage { extraLarge }
    bannerImage
    startDate { year month day }
    nextAiringEpisode { episode }
    trailer { id site }
    studios(isMain: true) { nodes { name } }
    ${CAST}
  }
}`;

type RawCast = {
  characters: {
    edges: Array<{
      role: string | null;
      node: { id: number; name: { full: string | null }; image: { large: string | null } | null } | null;
      voiceActors: Array<{ name: { full: string | null } }> | null;
    }>;
  } | null;
};
type RawDetail = RawCast & {
  format: string | null;
  episodes: number | null;
  duration: number | null;
  averageScore: number | null;
  genres: string[] | null;
  description: string | null;
  title: { english: string | null; romaji: string | null };
  coverImage: { extraLarge: string | null } | null;
  bannerImage: string | null;
  startDate: { year: number | null; month: number | null; day: number | null } | null;
  nextAiringEpisode: { episode: number } | null;
  trailer: { id: string | null; site: string | null } | null;
  studios: { nodes: Array<{ name: string }> } | null;
};

const toCast = (raw: RawCast): CastEntry[] =>
  (raw.characters?.edges ?? []).flatMap(({ role, node, voiceActors }, order) =>
    node?.name.full
      ? {
          // Not a person of TMDB: a page of that number would be somebody else's.
          id: -node.id,
          isCharacter: true as const,
          name: personInArabic(node.name.full),
          character: voiceActors?.[0]?.name.full ? t("Voiced by {name}", { name: personInArabic(voiceActors[0].name.full) }) : t(role === "MAIN" ? "Main character" : "Supporting character"),
          profilePath: node.image?.large ?? null,
          order,
        }
      : [],
  );

const ask = <T>(query: string, id: number) =>
  anilistRequest<{ Media: T | null }>(query, { id }, undefined, true).then((r) => r.Media).catch(() => null);

const casts = new Map<number, CastEntry[]>();

/** The characters of an entry, the best known first, and who speaks for them.
 *  None when AniList cannot be had. */
export async function anilistCast(kitsuId: number): Promise<CastEntry[]> {
  const known = casts.get(kitsuId);
  if (known) return known;
  const id = await kitsuToAnilist(kitsuId);
  const media = id ? await ask<RawCast>(CAST_QUERY, id) : null;
  const cast = media ? toCast(media) : [];
  if (cast.length > 0) casts.set(kitsuId, cast);
  return cast;
}

/** The page of an anime only AniList knows, as the newest often are. */
export async function anilistDetails(meta: Meta): Promise<AnimeDetailResult | null> {
  const id = meta.id.startsWith("anilist:") ? Number(meta.id.slice("anilist:".length)) : NaN;
  if (!id) return null;
  const [media, aniZip] = await Promise.all([ask<RawDetail>(DETAIL_QUERY, id), aniZipByAnilist(id).catch(() => null)]);
  if (!media) return null;
  const { year, month, day } = media.startDate ?? {};
  const listed = Object.values(aniZip?.episodes ?? {}).filter((e) => (e.seasonNumber ?? 1) > 0).length;
  const count = media.episodes ?? (media.nextAiringEpisode?.episode || listed);
  const episodes = Array.from({ length: count }, (_, i): KitsuEpisode => ({
    id: i + 1,
    number: i + 1,
    seasonNumber: 1,
    title: t("Episode {n}", { n: i + 1 }),
    synopsis: "",
    thumbnail: null,
    airdate: null,
    length: media.duration,
  }));
  mergeAniZipEpisodes(episodes, aniZip);

  const kind = media.format === "MOVIE" ? "movie" : "tv";
  const title = media.title.english ?? media.title.romaji ?? meta.name;
  const trailer = media.trailer?.site === "youtube" ? media.trailer.id : null;
  const backdrop = media.bannerImage ?? undefined;
  const imdbId = aniZip?.mappings?.imdb_id;
  return {
    detail: {
      ...emptyDetail(kind),
      id,
      imdbId: imdbId ?? null,
      title,
      originalTitle: title,
      overview: cleanStory(media.description),
      poster: media.coverImage?.extraLarge ?? undefined,
      backdrop,
      year: year ? String(year) : undefined,
      rating: media.averageScore ? (media.averageScore / 10).toFixed(1) : undefined,
      runtime: media.duration ? `${media.duration}m` : undefined,
      genres: media.genres ?? [],
      originalLanguage: "ja",
      spokenLanguages: ["Japanese"],
      productionCountries: ["Japan"],
      productionCompanies: (media.studios?.nodes ?? []).map((s) => s.name),
      trailerYtId: trailer,
      trailerCandidates: trailer ? [trailer] : [],
      gallery: { backdrops: backdrop ? [backdrop] : [], posters: [], logos: [] },
      cast: toCast(media),
      numberOfEpisodes: count,
      numberOfSeasons: kind === "tv" ? 1 : 0,
      firstAirDate: year ? [year, month ?? 1, day ?? 1].map((n) => String(n).padStart(2, "0")).join("-") : undefined,
    },
    episodes,
    streamers: [],
    imdbId,
    franchisePromise: franchiseOfAnilist(id).catch(() => []),
    enrichPromise: Promise.resolve(episodes),
    later: [],
    canonicalId: `anilist:${id}`,
  };
}
