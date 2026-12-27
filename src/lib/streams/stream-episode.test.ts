import { afterEach, describe, expect, it, vi } from "vitest";
import { redact } from "@/lib/redact";
import { OFFICE_5, titled } from "./__fixtures__/episode-packs";
import { judgeStream, logEpisode, streamFileName } from "./stream-episode";
import type { Stream } from "./types";

const HASH = "0e1efaf57634d73d03ab1f1d41d1c4fe1a2b3c4d";
const stream = (more: Partial<Stream>) => ({ addonId: "a", addonName: "Torrentio", ...more }) as Stream;
const hint = { season: 5, episode: 2, titles: titled(OFFICE_5) };

describe("which episode a source says it is", () => {
  it("by the name of the file, wherever the addon has it", () => {
    const title = "The.Office.US.S05.1080p\nThe.Office.US.S05E02.Business.Ethics.1080p.mkv\n👤 12 💾 1.2 GB";
    expect(streamFileName(stream({ title }))).toBe("The.Office.US.S05E02.Business.Ethics.1080p.mkv");
    expect(judgeStream(stream({ title }), hint)).toMatchObject({ verdict: "same", episodes: [2] });
    expect(judgeStream(stream({ behaviorHints: { filename: "The.Office.US.S05E01E02.Weight.Loss.mkv" }, url: "https://x.example/1" }), { season: 5, episode: 2 })).toMatchObject({ verdict: "within", episodes: [1, 2] });
    expect(judgeStream(stream({ title: "The Office S05E07 1080p WEB" }), hint).verdict).toBe("other");
    expect(judgeStream(stream({ title: "The Office US Complete" }), hint).verdict).toBe("unknown");
    expect(judgeStream(stream({ title }), undefined).verdict).toBe("unknown");
  });

  it("by its title where the number is of another list", () => {
    const named = { behaviorHints: { filename: "The.Office.US.S05E03.Business.Ethics.720p.mkv" } };
    expect(judgeStream(stream({ ...named, url: "https://x.example/1" }), hint).verdict).toBe("same");
    const wrong = { behaviorHints: { filename: "The.Office.US.S05E02.Weight.Loss.720p.mkv" } };
    expect(judgeStream(stream({ ...wrong, url: "https://x.example/1" }), hint).verdict).toBe("other");
    // A pack that is opened here has the right file as well.
    expect(judgeStream(stream({ ...wrong, infoHash: HASH }), hint).verdict).toBe("unknown");
  });
});

describe("the line in the log", () => {
  afterEach(() => vi.restoreAllMocks());
  it("says what was asked, what came and why, with no link and no key", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    logEpisode({ season: 5, episode: 2 }, { addon: "Torrentio", infoHash: HASH, fileIdx: 3, name: "S05/The.Office.US.S05E03.Business.Ethics.720p.mkv" }, "by title on tb");
    expect(warn.mock.calls[0]).toEqual(['[episode] S5E2 from Torrentio, 0e1efaf5, file 3, "The.Office.US.S05E03.Business.Ethics.720p", read S5E3: by title on tb']);
    expect(redact(String(warn.mock.calls[0][0]))).toBe(warn.mock.calls[0][0]);
    logEpisode({ season: 5, episode: 2 }, { addon: "x" }, "taken");
    expect(warn.mock.calls[1][0]).toBe("[episode] S5E2 from x, link, no name: taken");
    logEpisode({ season: null, episode: null }, { addon: "x" }, "a film");
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
