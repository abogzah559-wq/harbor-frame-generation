import { t } from "./translate";

const NAMES: Record<string, string> = {
  movie: "Movies",
  series: "Series",
  tv: "Live TV",
  channel: "Channels",
  channels: "Channels",
  anime: "Anime",
  "anime.series": "Anime",
  "anime.movie": "Anime movies",
  events: "Events",
  sports: "Sports",
  music: "Music",
  podcast: "Podcasts",
  audiobook: "Audiobooks",
  collections: "Collections",
  other: "Other",
};

/** The kind of a catalog ("movie", "tv"…) as addons write it, in Arabic. An addon's own kinds stay as they are. */
export function contentType(raw: string): string {
  const name = NAMES[raw.trim().toLowerCase()];
  return name ? t(name) : raw;
}
