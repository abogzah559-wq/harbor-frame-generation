import type { Meta } from "@/lib/cinemeta";

export type ListSource = "mdblist" | "trakt" | "tmdb" | "letterboxd" | "imdb" | "mal";

export interface CustomList {
  id: string;
  name: string;
  source: ListSource;
  ref: string;
  addedAt: number;
}

export type ListItem = Meta;

export type ListErrorReason = "missing-key" | "not-found" | "network" | "unparseable";

export class ListResolveError extends Error {
  constructor(
    public reason: ListErrorReason,
    public source: ListSource,
  ) {
    super(`${source}: ${reason}`);
  }
}
