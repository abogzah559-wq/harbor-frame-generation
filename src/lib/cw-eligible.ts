/** Which titles Continue Watching may show, wherever they come from. */
import { isCwDismissed } from "@/lib/cw-dismiss";
import { isAnimeCwItem, isCwMember, type LibraryItem } from "@/lib/stremio";

/** `animeElsewhere`: anime is only shown in its own room. */
export function belongsInCw(i: LibraryItem, animeElsewhere: boolean): boolean {
  return (
    (i.type as string) !== "other" &&
    !i._id.startsWith("iptv:") &&
    !isCwDismissed(i) &&
    isCwMember(i) &&
    !(animeElsewhere && isAnimeCwItem(i))
  );
}

/** The same title under two ids has the same key; empty when it has no name. */
export function cwNameKey(i: LibraryItem): string {
  const name = (i.name ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "").trim();
  return name && `${i.type}:${name}`;
}
