/**
 * Where an anime's pictures come from. Each source gives what it has with the
 * size measured, and rejects when it could not be asked.
 */
import { anilistPictures } from "@/lib/anilist/browse";
import { anilistFranchise } from "@/lib/anilist/relations";
import { tmdbSized } from "@/lib/image-cache/tmdb-size";
import { animeKitsuMeta } from "@/lib/providers/anime-kitsu-addon";
import { animeLinks, type AnimeLinks } from "@/lib/providers/anime-links";
import { aniZipById } from "@/lib/providers/anizip";
import { fanartMovie, fanartTv } from "@/lib/providers/fanart";
import { stripFranchiseSuffix } from "@/lib/providers/jikan";
import { kitsuPictures } from "@/lib/providers/kitsu";
import { tmdbAnimeMatch } from "@/lib/providers/tmdb/tmdb-anime";
import { imageLangRank } from "@/lib/providers/tmdb/tmdb-image-lang";
import { tmdbPictures } from "@/lib/providers/tmdb/tmdb-images";
import { tvdbBackgrounds } from "@/lib/providers/tvdb";
import { CARD_PIXELS, isSharp, SLOTS, type Found, type Kind } from "./choose";
import { measured } from "./measure";

export type Keys = { tmdb: string; fanart: string; tvdb?: string };
export type Source = (links: AnimeLinks, keys: Keys) => Promise<Found[]>;

const ORIGINAL_LANG = "ja";
/** The hosts' copies that are 500 to 550 pixels wide: as many as a card can show. */
const CARD = { tmdb: "w500", metahub: "medium", kitsu: "large" } as const;

/** Cinemeta's pictures. */
const metahub = (what: "poster" | "background", imdb: string, size: string) =>
  `https://images.metahub.space/${what}/${size}/${imdb}/img`;

// ---- posters ----

const tmdbPosters: Source = async ({ tmdb }, keys) => {
  if (!keys.tmdb || !tmdb || tmdb.season === 0) return [];
  const later = tmdb.season !== undefined && tmdb.season > 1;
  const path = `${tmdb.kind}/${tmdb.id}${later ? `/season/${tmdb.season}` : ""}`;
  const all = await tmdbPictures(keys.tmdb, path, "posters", ORIGINAL_LANG);
  const sharp = all.filter((p) => isSharp(p, SLOTS.poster));
  const pool = sharp.length ? sharp : all;
  // In the language the user wants on pictures; TMDB's order decides among those.
  const rank = (lang: string | null) => imageLangRank(lang, ORIGINAL_LANG);
  const first = Math.max(...pool.map((p) => rank(p.lang)));
  return pool
    .filter((p) => rank(p.lang) === first)
    .map(({ url, width, height }) => ({ url, width, height, card: tmdbSized(url, CARD.tmdb) }));
};

const showPoster: Source = async ({ imdb }) =>
  imdb ? measured(metahub("poster", imdb, "big"), metahub("poster", imdb, CARD.metahub)) : [];

const metahubPoster: Source = async (links, keys) => (links.isShow ? showPoster(links, keys) : []);

const kitsuPoster: Source = async ({ kitsu }) => {
  const poster = kitsu ? (await kitsuPictures(kitsu))?.poster : null;
  return measured(poster?.original, poster?.[CARD.kitsu]);
};

const anilistCover: Source = async ({ anilist }) => {
  return measured(anilist ? (await anilistPictures(anilist))?.cover : null);
};

// ---- backdrops ----

const tmdbBackdrops: Source = async ({ tmdb }, keys) => {
  if (!keys.tmdb || !tmdb) return [];
  const all = await tmdbPictures(keys.tmdb, `${tmdb.kind}/${tmdb.id}`, "backdrops", ORIGINAL_LANG);
  return all.map(({ url, width, height, lang }) => ({ url, width, height, plain: lang === null }));
};

const fanartBackdrop: Source = async ({ tmdb, tvdb }, keys) => {
  if (!keys.fanart) return [];
  const film = tmdb?.kind === "movie";
  const art = film ? await fanartMovie(keys.fanart, tmdb.id) : tvdb ? await fanartTv(keys.fanart, tvdb) : null;
  return measured(art?.backdrops[0]);
};

const metahubBackdrop: Source = async ({ imdb }) => (imdb ? measured(metahub("background", imdb, "big")) : []);

const kitsuCover: Source = async ({ kitsu }) => {
  return measured(kitsu ? (await kitsuPictures(kitsu))?.cover?.original : null);
};

const addonBackdrop: Source = async ({ ids }) => {
  return measured((await animeKitsuMeta(ids[0]))?.background);
};

/** All that TheTVDB has where the user gave a key, or else the one AniZip passes on. */
const tvdbBackdrop: Source = async ({ ids, tvdb, tmdb }, keys) => {
  // The number of a film can be the one of another title there.
  const all = keys.tvdb && tvdb && tmdb?.kind !== "movie" ? await tvdbBackgrounds(keys.tvdb, tvdb) : [];
  if (all.length > 0) return all;
  const images = (await aniZipById(ids.find((id) => id.startsWith("kitsu:")) ?? ids[0]))?.images;
  return measured(images?.find((i) => i.coverType === "Fanart")?.url);
};

const anilistBanner: Source = async ({ anilist }) => {
  return measured(anilist ? (await anilistPictures(anilist))?.banner : null);
};

/** TMDB's by name: for what the links do not know, and for an entry whose link has too
 *  little. A film among a show's specials has a page of its own there, and so has a
 *  show that was listed twice. */
const tmdbByName: Source = async ({ ids, tmdb, isShow }, keys) => {
  if (!keys.tmdb) return [];
  const meta = await animeKitsuMeta(ids[0]);
  if (!meta) return [];
  const kind = meta.type === "movie" ? "movie" : "tv";
  // A later season is on the page of its show, which began in another year.
  const year = isShow || kind === "movie" ? meta.releaseInfo?.slice(0, 4) : undefined;
  const match = await tmdbAnimeMatch(keys.tmdb, stripFranchiseSuffix(meta.name), year, kind);
  // With no year to go by, nor a page that is known, the name has to be the same.
  if (!match || (!match.same && (tmdb || !year)) || (tmdb?.kind === kind && tmdb.id === match.id)) return [];
  return tmdbBackdrops({ ids, isShow: true, tmdb: { kind, id: match.id } }, keys);
};

/** The first of the series it belongs to. */
const ofTheSeries: Source = async ({ anilist }, keys) => {
  if (!anilist) return [];
  const family = await anilistFranchise(anilist);
  const first = family.filter((n) => n.year && !n.upcoming).sort((a, b) => a.year! - b.year!)[0];
  if (!first) return [];
  const links = await animeLinks(`anilist:${first.id}`);
  return (await Promise.all(SHOW_BACKDROPS.map((source) => source(links, keys)))).flat();
};

const SHOW_BACKDROPS = [tmdbBackdrops, fanartBackdrop, metahubBackdrop, kitsuCover];

/** Asked group by group, for as long as nothing found is `least` pixels across.
 *  Of two equal pictures the source that comes first is taken. */
export const SOURCES: Record<Kind, Array<{ least: number; ask: Source[] }>> = {
  poster: [
    { least: SLOTS.poster.least, ask: [tmdbPosters, metahubPoster, kitsuPoster] },
    { least: SLOTS.poster.least, ask: [anilistCover] },
    // A season's own cover is worth more than the show's, unless a card would enlarge it.
    { least: CARD_PIXELS, ask: [showPoster] },
  ],
  // A row of cards asks at the same moment: the links and what Kitsu and AniList have
  // are one question for all of them.
  card: [
    { least: CARD_PIXELS, ask: [kitsuPoster] },
    { least: CARD_PIXELS, ask: [anilistCover, metahubPoster] },
  ],
  backdrop: [
    { least: SLOTS.backdrop.least, ask: SHOW_BACKDROPS },
    { least: SLOTS.backdrop.least, ask: [tmdbByName, addonBackdrop, tvdbBackdrop, anilistBanner] },
    { least: SLOTS.backdrop.least, ask: [ofTheSeries] },
  ],
};
