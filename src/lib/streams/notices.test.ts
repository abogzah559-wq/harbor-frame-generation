import { describe, expect, it } from "vitest";
import type { DebridStore } from "@/lib/debrid/types";
import { splitMessages } from "./notices";
import { parseStream } from "./parser";
import { readRows } from "./pipeline";
import type { Stream } from "./types";

const row = (addon: string, s: Partial<Stream>): Stream => ({ addonId: addon, addonName: addon, addonUrl: `https://${addon}.test/manifest.json`, ...s });
const video = (addon: string, name: string) => row(addon, { name, title: "The.Film.2024.1080p.WEB-DL.x264-GRP.mkv\n💾 4 GB", url: `https://${addon}.test/1.mkv` });
const torrentio = (service: string, title: string) => row("torrentio", { name: `Torrentio\n${service} error`, title, url: "https://torrentio.test/videos/failed_access_v3.mp4" });
const badRd = torrentio("RD", "Invalid RealDebrid ApiKey/Token!");
const told = (...rows: Stream[]) => splitMessages(rows.map(parseStream)).notices.map((n) => [n.addonName, n.reason, n.service]);

describe("a message of an addon", () => {
  it("about its key names the service", () => {
    expect(told(badRd)).toEqual([["torrentio", "badKey", "rd"]]);
    expect(told(torrentio("TB", "Invalid TorBox ApiKey/Token!"))).toEqual([["torrentio", "badKey", "tb"]]);
    expect(told(torrentio("AD", "Invalid AllDebrid ApiKey/Token!"))).toEqual([["torrentio", "badKey", "ad"]]);
    expect(told(torrentio("DL", "Invalid DebridLink ApiKey/Token!"))).toEqual([["torrentio", "badKey", "dl"]]);
    expect(told(row("comet", { name: "[❌] realdebrid", description: "realdebrid: Invalid API key.\nPlease check your configuration.", url: "https://comet.test/playback/x" }))).toEqual([["comet", "badKey", "rd"]]);
  });
  it("about a subscription is told apart from a wrong key", () => {
    expect(told(torrentio("RD", "Expired/invalid RealDebrid subscription!"))).toEqual([["torrentio", "ended", "rd"]]);
  });
  it("about a failure is known by its sign, alone, or after the name of the addon", () => {
    for (const name of ["Error", "⚠ Error", "[error] Comet", "Comet [stream error]", "comet error"]) expect(told(row("comet", { name, url: "https://comet.test/e" })), name).toEqual([["comet", "error", undefined]]);
  });
  it("about a failure is told only when the addon had no sources", () => {
    const failed = torrentio("RD", "Something went wrong");
    expect(told(failed)).toEqual([["torrentio", "error", "rd"]]);
    expect(told(failed, video("torrentio", "[RD+] Torrentio"))).toEqual([]);
  });
  it("about anything else is left out in silence", () => {
    const other = [row("a", { name: "Donation needed", url: "https://a.test/" }), row("b", { name: "Searches disabled", description: "use a debrid provider", url: "https://b.test/" })];
    expect(splitMessages(other.map(parseStream))).toEqual({ videos: [], notices: [] });
  });
  it("is not seen in the name of a video", () => {
    const videos = [
      row("a", { name: "Human Error", title: "Human.Error.2024.1080p.WEB-DL.mkv", url: "https://a.test/1.mkv" }),
      row("a", { name: "The Comedy of Errors", url: "https://a.test/2.mkv" }),
      row("a", { name: "Trial and Error", title: "S01E01", infoHash: "1".repeat(40) }),
      ...["Human Error", "Trial & Error", "Trial and Error"].map((name) => row("a", { name, url: "https://a.test/4.mkv" })),
      row("a", { name: "Bad Account", title: "Bad.Account.2160p.mkv", url: "https://a.test/3.mkv" }),
    ].map(parseStream);
    expect(splitMessages(videos)).toEqual({ videos, notices: [] });
  });
});

describe("servers of a service whose key an addon says is refused", () => {
  const mediafusion = row("elfhosted", {
    name: "MediaFusion | ElfHosted 🧲 RD ⚡️ 1080p",
    description: "🎞️ avc 🎵 AAC\n📦 7.17 GB\n🔗 ElfCache",
    url: "https://elfhosted.test/playback/1",
  });
  const rows = [badRd, mediafusion, video("other", "[TB+] Other"), row("p2p", { name: "P2P", title: "The.Film.2024.1080p.mkv\n👤 50 💾 4 GB", infoHash: "1".repeat(40) })];
  const read = (more: Partial<Parameters<typeof readRows>[1]> = {}) => {
    const r = readRows(rows, { debrids: [], ...more });
    return { names: r.videos.map((v) => v.addonName), hides: r.notices[0].hides };
  };
  const working = [{ slug: "rd" } as DebridStore];

  it("go for all addons, the others stay", () => {
    expect(read()).toEqual({ names: ["other", "p2p"], hides: 1 });
  });
  it("stay when the service accepts the viewer's own key", () => {
    expect(read({ debrids: working })).toEqual({ names: ["elfhosted", "other", "p2p"], hides: 0 });
  });
  it("come back when the viewer asks for them", () => {
    expect(read({ keepReported: true })).toEqual({ names: ["elfhosted", "other", "p2p"], hides: 0 });
  });
  it("so do those of a subscription that has ended", () => {
    const ended = (keepReported: boolean) => readRows(rows.slice(1), { debrids: [], stoppedDebrids: ["rd"], keepReported });
    expect([ended(false), ended(true)].map((r) => [r.videos.length, r.hidden])).toEqual([[2, 1], [3, 0]]);
  });
});
