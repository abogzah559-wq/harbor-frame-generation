import { animeNameById } from "@/lib/anime-names";
import { isAnimeId } from "@/lib/providers/anime-links";

/**
 * Which part of a wide picture stays when a banner is flatter than it, as an
 * `object-position`. In the pictures of anime heads reach up to the top edge, so
 * all that does not fit is left out at the bottom, which lies in the shade of the
 * page anyway. Pictures of other titles keep the place their banner gives them.
 */
export const pictureFocus = (id: string): string | undefined => (isAnimeId(id) || animeNameById(id) ? "50% 0%" : undefined);
