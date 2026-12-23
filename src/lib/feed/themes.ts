import type { Meta } from "@/lib/cinemeta";
import { topMovies, topSeries } from "@/lib/cinemeta";
import { dailySeed, pickRandom } from "./tags";
import { t } from "@/lib/i18n";

export type Shelf = {
  id: string;
  title: string;
  kicker?: string;
  fetch: (page?: number) => Promise<Meta[]>;
};

export function fallbackShelves(): Shelf[] {
  const genres = ["Drama", "Comedy", "Action", "Crime", "Sci-Fi", "Thriller", "Horror", "Romance"];
  const seed = dailySeed();
  const picked = pickRandom(genres, 5, seed);
  const all: Shelf[] = [
    { id: "cinemeta_movies", title: "Top Movies", fetch: () => topMovies() },
    { id: "cinemeta_series", title: "Top Series", fetch: () => topSeries() },
    ...picked.map((g) => ({
      id: `cinemeta_${g}`,
      title: t("Top {genre} Movies", { genre: t(g) }),
      fetch: () => topMovies(g),
    })),
  ];
  return all;
}
