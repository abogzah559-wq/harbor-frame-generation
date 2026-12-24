/** An id of one of the anime sites, as Harbor writes them: "kitsu:7442". */
export const isAnimeId = (id: string): boolean => /^(kitsu|mal|anilist|anidb):/.test(id);

/** What was watched is named "kitsu:7442:3": the episode's number, without a season. */
export const isAnimeEpisode = (id: string, videoId: string): boolean => isAnimeId(id) && videoId.split(":").length === 3;
