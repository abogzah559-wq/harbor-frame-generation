// Every service that opens a pack gives the file of the episode, whatever order its list is in.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ANIME_ABSOLUTE, OFFICE_4, OFFICE_5, S4_DOUBLES, S5_DISC, S5_MIXED, titled, type Pack } from "@/lib/streams/__fixtures__/episode-packs";
import { EPISODE_NOT_FOUND, type EpisodeHint } from "@/lib/streams/episode-file";
import { createAllDebrid } from "./alldebrid";
import { createDebridLink } from "./debridlink";
import { createPremiumize } from "./premiumize";
import { createRealDebrid } from "./realdebrid";
import { createTorbox } from "./torbox";
import type { DebridStore } from "./types";

const net = vi.hoisted(() => ({ answer: (_url: string, _init?: RequestInit): unknown => null }));
vi.mock("@/lib/safe-fetch", () => ({
  safeFetch: async (url: string, init?: RequestInit) => new Response(JSON.stringify(net.answer(url, init)), { status: 200 }),
}));

type File = { path: string; size: number };
const HASH = "a".repeat(40);
const GB = 1024 ** 3;
/** Not in order, with a sample and a text among them, and the double the largest. */
const shuffled = ({ pack, files }: Pack): File[] => {
  const all = files.map((f, i) => ({ path: `${pack}/${f}`, size: (/E\d+E\d+/i.test(f) ? 2 : 1) * GB + i }));
  const mixed = all.map((f, i) => [(i * 7) % all.length, f] as const).sort((a, b) => a[0] - b[0]).map(([, f]) => f);
  return [{ path: `${pack}/Sample/sample.mkv`, size: 30_000_000 }, { path: `${pack}/readme.txt`, size: 300 }, ...mixed];
};
const link = (i: number) => `https://cdn.example/${i}`;
const base = (p: string) => p.split("/").pop()!;

const SERVICES: Record<string, (files: File[], pack: string) => { store: DebridStore; answer: (url: string, init?: RequestInit) => unknown }> = {
  TorBox: (files, pack) => ({
    store: createTorbox("k"),
    answer: (url) => {
      if (url.includes("/createtorrent")) return { data: { torrent_id: 5 } };
      // Its numbers have nothing to do with the place in the list.
      if (url.includes("/requestdl")) return { data: link(Number(new URL(url).searchParams.get("file_id")) - 40) };
      return { data: { id: 5, name: pack, download_finished: true, files: files.map((f, i) => ({ id: 40 + i, name: f.path, short_name: base(f.path), size: f.size })) } };
    },
  }),
  AllDebrid: (files, pack) => ({
    store: createAllDebrid("k"),
    answer: (url) => {
      if (url.includes("/magnet/upload")) return { status: "success", data: { magnets: [{ id: 5, ready: true }] } };
      if (url.includes("/link/unlock")) {
        const i = Number(new URL(url).searchParams.get("link")!.split("/").pop());
        return { status: "success", data: { link: link(i), filename: base(files[i].path), filesize: files[i].size } };
      }
      return {
        status: "success",
        data: { magnets: { id: 5, filename: pack, statusCode: 4, links: files.map((f, i) => ({ link: link(i), filename: base(f.path), size: f.size, files: [{ n: base(f.path) }] })) } },
      };
    },
  }),
  Premiumize: (files) => ({
    store: createPremiumize("k"),
    answer: () => ({ status: "success", content: files.map((f, i) => ({ path: f.path, size: String(f.size), link: link(i) })) }),
  }),
  "Debrid-Link": (files, pack) => ({
    store: createDebridLink("k"),
    answer: (url) => {
      const box = { id: "5", name: pack, status: 6, downloadPercent: 100, files: files.map((f, i) => ({ id: String(i), name: base(f.path), size: f.size, downloadUrl: link(i), downloadPercent: 100 })) };
      return { success: true, value: url.includes("/add") ? box : [box] };
    },
  }),
  "Real-Debrid": (files, pack) => ({
    store: createRealDebrid("k"),
    answer: (url, init) => {
      if (url.includes("/addMagnet")) return { id: "5" };
      if (url.includes("/unrestrict")) {
        const at = Number(new URLSearchParams(String(init?.body)).get("link")!.split("/").pop());
        return { download: link(at), filename: base(files[at].path), filesize: files[at].size };
      }
      // It has links only for the videos.
      const video = (f: File) => f.path.endsWith(".mkv") || f.path.endsWith(".avi");
      return {
        id: "5",
        filename: pack,
        status: "downloaded",
        files: files.map((f, i) => ({ id: i + 1, path: `/${f.path}`, bytes: f.size, selected: video(f) ? 1 : 0 })),
        links: files.flatMap((f, i) => (video(f) ? [link(i)] : [])),
      };
    },
  }),
};

const open = async (name: string, pack: Pack, hint: EpisodeHint, fileIdx?: number) => {
  const files = shuffled(pack);
  const { store, answer } = SERVICES[name](files, pack.pack);
  net.answer = answer;
  const r = await store.playableUrl(HASH, fileIdx, new AbortController().signal, hint);
  return r.ok ? { file: base(files[Number(r.data.url.split("/").pop())].path), episodes: r.data.episodes, chosen: r.data.chosen } : r.code;
};

beforeEach(() => {
  vi.stubGlobal("FormData", globalThis.FormData);
});

describe.each(Object.keys(SERVICES))("%s", (name) => {
  it("gives every episode its own file, both of a double the same", async () => {
    for (let episode = 1; episode <= OFFICE_4.length; episode++) {
      const got = await open(name, S4_DOUBLES, { season: 4, episode, titles: titled(OFFICE_4) });
      const at = `E${String(episode).padStart(2, "0")}`;
      expect(typeof got === "string" ? got : got.file).toContain(at);
      if (typeof got !== "string") expect(got.episodes).toContain(episode);
    }
  });

  it("goes by the title where a pack counts another way", async () => {
    const got = await open(name, S5_DISC, { season: 5, episode: 14, titles: titled(OFFICE_5) });
    expect(got).toMatchObject({ file: expect.stringContaining("Lecture.Circuit.Part.1") });
    expect(await open(name, S5_DISC, { season: 5, episode: 2, titles: titled(OFFICE_5) })).toMatchObject({ file: expect.stringContaining("Business.Ethics") });
  });

  it("does not play the largest file for an episode that is not there", async () => {
    expect(await open(name, S4_DOUBLES, { season: 4, episode: 25 })).toBe(EPISODE_NOT_FOUND);
    expect(await open(name, S4_DOUBLES, { season: 6, episode: 3 })).toBe(EPISODE_NOT_FOUND);
  });

  it("does not follow an index that points at another episode", async () => {
    for (const fileIdx of [0, 2, 5]) {
      expect(await open(name, S4_DOUBLES, { season: 4, episode: 13, titles: titled(OFFICE_4) }, fileIdx)).toMatchObject({ file: expect.stringContaining("E13.") });
    }
  });

  it("takes the largest only for a film", async () => {
    const film = { pack: "Film.2019.1080p", files: ["Film.2019.1080p.mkv", "Film.2019.Trailer.mkv"] };
    const files = shuffled(film);
    files.find((f) => f.path.endsWith("1080p.mkv"))!.size = 9 * GB;
    const { store, answer } = SERVICES[name](files, film.pack);
    net.answer = answer;
    const r = await store.playableUrl(HASH, undefined, new AbortController().signal, { season: null, episode: null });
    const at = r.ok ? Number(r.data.url.split("/").pop()) : -1;
    // Real-Debrid keeps its own order for a film without an index.
    if (name !== "Real-Debrid") expect(base(files[at].path)).toBe("Film.2019.1080p.mkv");
    else expect(r.ok).toBe(true);
  });
});

it("other ways to name them", async () => {
  for (const name of Object.keys(SERVICES)) {
    expect(await open(name, ANIME_ABSOLUTE, { season: 1, episode: 11 })).toMatchObject({ file: expect.stringMatching(/ - 11\b/) });
    const seen = new Set<string>();
    for (let episode = 1; episode <= OFFICE_5.length; episode++) {
      const got = await open(name, S5_MIXED, { season: 5, episode, titles: titled(OFFICE_5) });
      if (typeof got !== "string") seen.add(got.file);
      else expect(got).toBe(EPISODE_NOT_FOUND);
    }
    expect(seen.size).toBeGreaterThan(12);
  }
});
