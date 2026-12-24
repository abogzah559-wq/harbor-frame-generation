import { expect, it } from "vitest";
import { ownRows, withOwnImages, type SourceFolder, type SourceRow } from "./custom-sources";

const folder = (id: string, more: Partial<SourceFolder> = {}): SourceFolder =>
  ({ id, title: id, coverImageUrl: `${id}.jpg`, focusGifUrl: null, sources: [], ...more }) as SourceFolder;
const row = (id: string, folders: SourceFolder[]): SourceRow => ({ id, title: "Genres", folders }) as SourceRow;

it("a cover set by hand takes the place of a logo and of a picture from the list", () => {
  const own = withOwnImages(folder("a", { art: "content", logo: { kind: "network", id: 1 }, coverCrop: true, spareCoverUrl: "s.jpg" }), "mine.jpg", "");
  expect(own).toEqual(folder("a", { coverImageUrl: "mine.jpg" }));
});

it("a new GIF leaves the cover as it is, and an empty cover the logo", () => {
  const cropped = folder("a", { coverCrop: true, spareCoverUrl: "s.jpg" });
  expect(withOwnImages(cropped, "a.jpg", "mine.gif")).toEqual({ ...cropped, focusGifUrl: "mine.gif" });
  const logo = { kind: "network", id: 1 } as const;
  expect(withOwnImages(folder("a", { logo, coverImageUrl: null }), "", "").logo).toEqual(logo);
  expect(withOwnImages(folder("a", { logo, art: "content" }), "a.jpg", "mine.gif")).toEqual(folder("a", { logo, art: "content", focusGifUrl: "mine.gif" }));
});

it("the user's rows are shown beside the built-in ones, unless they are a mere copy", () => {
  const builtIn = [row("nuvio-genres", [folder("a"), folder("b")])];
  const copy = row("1", [folder("a"), folder("b")]);
  const covers = row("2", [folder("a", { coverImageUrl: "mine.jpg" }), folder("b")]);
  const others = row("3", [folder("c")]);
  expect(ownRows([copy, covers, others], builtIn)).toEqual([covers, others]);
});
