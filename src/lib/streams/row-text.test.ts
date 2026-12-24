import { describe, expect, it } from "vitest";
import { parseStream } from "./parser";
import { extraLines, releaseName } from "./row-text";
import type { Stream } from "./types";

const row = (s: Partial<Stream>) => parseStream({ addonId: "a", addonName: "Addon", ...s } as Stream);

const torrentio = row({
  addonName: "Torrentio",
  name: "Torrentio\n1080p",
  title: "The Office (US) (2005) Season 1-9 S01-S09 (1080p BluRay x265 HEVC 10bit AAC 5.1 Silence) [QxR]\nSeason 4/The Office (US) (2005) - S04E01-E02 - Fun Run (1080p BluRay x265 Silence).mkv\n👤 421 💾 1.23 GB ⚙️ 1337x\n🇬🇧 / 🇷🇺",
  infoHash: "1".repeat(40),
  behaviorHints: { filename: "The Office (US) (2005) - S04E01-E02 - Fun Run (1080p BluRay x265 Silence).mkv" },
});
const mediafusion = row({
  addonName: "MediaFusion | ElfHosted",
  name: "MediaFusion | ElfHosted 🧲 RD ⚡️ 1080p",
  description: "📀 BluRay 🎞️ av1 🎵 OPUS 🔊 5.1\n📦 7.17 GB ▶️ 160\n🌐 English + Russian\n🔗 ElfCache",
  url: "https://a.test/1",
});

describe("the text of a source", () => {
  it("has the name of the file", () => {
    expect(releaseName(torrentio)).toBe("The Office (US) (2005) - S04E01-E02 - Fun Run (1080p BluRay x265 Silence).mkv");
    expect(releaseName(row({ title: "The.Film.2024.1080p.WEB-DL.x264-GRP\n👤 48 💾 2.3 GB ⚙️ RARBG" }))).toBe("The.Film.2024.1080p.WEB-DL.x264-GRP");
    expect(releaseName(mediafusion)).toBe("");
  });
  it("keeps what only the addon knows", () => {
    expect(extraLines(torrentio)).toEqual(["The Office (US) (2005) Season 1-9 S01-S09 (1080p BluRay x265 HEVC 10bit AAC 5.1 Silence) [QxR]", "⚙️ 1337x"]);
    expect(extraLines(mediafusion).at(-1)).toBe("🔗 ElfCache");
  });
  it("does not repeat what the row says itself", () => {
    const said = [...extraLines(torrentio), ...extraLines(mediafusion)].join(" ");
    for (const w of ["💾", "👤", "📦", "av1", "OPUS", "MediaFusion", "Torrentio", "🇬🇧"]) expect(said).not.toContain(w);
  });
  it("leaves the own words of a list its owner arranged", () => {
    expect(extraLines(row({ name: "🔥 Best pick\n2160p", description: "Tier one group · seeds fast" }))).toEqual(["🔥 Best pick", "Tier one group · seeds fast"]);
  });
});
