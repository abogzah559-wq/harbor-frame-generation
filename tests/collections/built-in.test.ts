import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hasArabic } from "@/lib/arabic-text";
import { catalogPicture, COLLECTIONS_CATALOG } from "@/lib/collections-catalog";
import type { SourceFolder, SourceRow } from "@/lib/custom-sources";
import arNames from "@/lib/i18n/locales/ar-names";

/** The built-in collections look the same on every PC, whatever keys, line or
 *  older version it has: all they show comes with the program. */
const rows = JSON.parse(readFileSync("public/nuvio/presets.json", "utf8")) as SourceRow[];
const folders = rows.flatMap((r) => r.folders);
const bad = (wrong: (f: SourceFolder) => boolean) => folders.filter(wrong).map((f) => f.title);
/** What the tile draws behind its logo or name. */
const drawn = (f: SourceFolder) => (f.logo ? f.heroBackdropUrl : f.coverImageUrl);

describe("the built-in collections", () => {
  it("have pictures of their own, not one of a list that changes", () => {
    expect(bad((f) => f.art === "content")).toEqual([]);
    expect(bad((f) => !drawn(f))).toEqual([]);
  });
  it("come with their logo, or with the word that there is none", () => {
    expect(bad((f) => !!f.logo && !f.titleLogoUrl && f.logo.kind !== "none")).toEqual([]);
  });
  it("name no file that is not there", () => {
    const local = folders.flatMap((f) => [f.coverImageUrl, f.heroBackdropUrl, f.titleLogoUrl]).filter((u): u is string => !!u?.startsWith("/"));
    expect(local.length).toBeGreaterThan(20);
    expect(local.filter((u) => !existsSync(`public${u}`))).toEqual([]);
  });
  it("never show one picture twice in a row", () => {
    for (const r of rows) {
      const pictures = r.folders.map(drawn);
      expect(pictures.filter((p, i) => pictures.indexOf(p) !== i)).toEqual([]);
      const spare = r.folders.map((f) => f.spareCoverUrl).filter(Boolean);
      expect(new Set(spare).size).toBe(spare.length);
    }
  });
  it("on Home have a picture ready for a cover from the slow host", () => {
    const home = ["nuvio-discover", "nuvio-genres", "nuvio-moods", "nuvio-based-on", "nuvio-anime", "nuvio-anime-genres", "nuvio-anime-moods"];
    const slow = rows.filter((r) => home.includes(r.id)).flatMap((r) => r.folders).filter((f) => f.coverImageUrl?.includes("art.joryuzero.com"));
    expect(slow.length).toBeGreaterThan(0);
    expect(slow.filter((f) => !f.spareCoverUrl).map((f) => f.title)).toEqual([]);
  });
});

describe("the film series", () => {
  const ids = COLLECTIONS_CATALOG.map((c) => c.id);
  const films = COLLECTIONS_CATALOG.map((c) => c.film).filter(Boolean);

  it("have a number at TMDB, each its own", () => {
    expect(new Set(ids).size).toBe(ids.length);
    expect(COLLECTIONS_CATALOG.filter((c) => !c.id).map((c) => c.name)).toEqual(["Cloverfield"]);
  });
  it("have a picture that needs no key, each its own", () => {
    expect(new Set(films).size).toBe(films.length);
    // No picture of these films is fit for a tile.
    expect(COLLECTIONS_CATALOG.filter((c) => !catalogPicture(c)).map((c) => c.name)).toEqual(["Magic Mike"]);
  });
  it("have an Arabic name that needs no key", () => {
    expect(COLLECTIONS_CATALOG.filter((c) => !hasArabic(arNames[c.name])).map((c) => c.name)).toEqual([]);
  });
});
