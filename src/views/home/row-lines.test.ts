import { describe, expect, it } from "vitest";
import { rowLines } from "./row-lines";

const at = (rows: Record<string, number | null>, columns = 9) =>
  rowLines(Object.keys(rows), columns, (k) => rows[k]).map((l) => l.map((p) => `${p.row}:${p.columns}`).join(" + "));

describe("rowLines", () => {
  it("leaves long rows and collections alone", () => {
    expect(at({ a: 20, folders: null, b: 9, c: 7 })).toEqual(["a:9", "folders:9", "b:9", "c:9"]);
  });

  it("starts the next row of posters where a short one ends", () => {
    expect(at({ sagas: 6, folders: null, shahid: 30, c: 20 })).toEqual(["sagas:6 + shahid:3", "folders:9", "c:9"]);
    expect(at({ a: 3, b: 4, c: 20 })).toEqual(["a:3 + b:4 + c:2"]);
  });

  it("gives a short row at the end a part of the row before it", () => {
    expect(at({ a: 20, folders: null, list: 2 })).toEqual(["a:7 + list:2", "folders:9"]);
  });

  it("gives a title the room of two posters", () => {
    expect(at({ one: 1, b: 20 })).toEqual(["one:2 + b:7"]);
  });

  it("shows a short row that is all there is", () => {
    expect(at({ list: 2 })).toEqual(["list:2"]);
  });
});
