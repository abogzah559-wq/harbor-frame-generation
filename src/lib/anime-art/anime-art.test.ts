import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sizeFromBytes } from "@/lib/image-cache/picture-size";
import { best, isSharp, SLOTS, type Found } from "./choose";

const u16 = (n: number) => [n >> 8, n & 255];
/** The start of a JPEG of this size, after a colour profile of `before` bytes. */
function jpeg(width: number, height: number, before = 40): Uint8Array {
  const profile = [0xff, 0xe2, ...u16(before + 2), ...Array<number>(before).fill(0)];
  return new Uint8Array([0xff, 0xd8, ...profile, 0xff, 0xc2, 0, 17, 8, ...u16(height), ...u16(width), 3, ...Array<number>(12).fill(0)]);
}

describe("the size of a picture from its first bytes", () => {
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
  const pad = (bytes: number[]) => new Uint8Array([...bytes, ...Array<number>(30).fill(0)]);

  it("reads a JPEG, also after a long profile, and says when it is not there yet", () => {
    expect(sizeFromBytes(jpeg(1000, 1500))).toEqual({ width: 1000, height: 1500 });
    expect(sizeFromBytes(jpeg(1000, 1500, 9000))).toEqual({ width: 1000, height: 1500 });
    expect(sizeFromBytes(jpeg(1000, 1500, 9000).subarray(0, 4000))).toBeNull();
  });
  it("reads a PNG and the three kinds of WebP", () => {
    expect(sizeFromBytes(pad([0x89, ...ascii("PNG"), 13, 10, 26, 10, 0, 0, 0, 13, ...ascii("IHDR"), 0, 0, 7, 128, 0, 0, 4, 56]))).toEqual({ width: 1920, height: 1080 });
    const webp = (kind: string, rest: number[]) => sizeFromBytes(pad([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP"), ...ascii(kind), 0, 0, 0, 0, ...rest]));
    expect(webp("VP8X", [0, 0, 0, 0, 0x7f, 7, 0, 0x37, 4, 0])).toEqual({ width: 1920, height: 1080 });
    expect(webp("VP8 ", [0, 0, 0, 0x9d, 1, 0x2a, 0x80, 7, 0x38, 4])).toEqual({ width: 1920, height: 1080 });
    const bits = 1919 | (1079 << 14);
    expect(webp("VP8L", [0x2f, bits & 255, (bits >> 8) & 255, (bits >> 16) & 255, bits >>> 24])).toEqual({ width: 1920, height: 1080 });
  });
  it("knows a page that is not a picture", () => {
    expect(sizeFromBytes(new TextEncoder().encode("<!doctype html><html><head><title>404</title>"))).toBeNull();
  });
});

describe("the choice", () => {
  const pic = (url: string, width: number, height: number, plain?: boolean): Found => ({ url, width, height, plain });
  const backdrop = (...found: Found[]) => best(found, SLOTS.backdrop)?.url;

  it("takes the largest, and the first source among those larger than any screen", () => {
    expect(backdrop(pic("a", 1920, 1080), pic("b", 3840, 2160))).toBe("b");
    expect(backdrop(pic("a", 3840, 2160), pic("b", 5000, 2813))).toBe("a");
    expect(best([pic("a", 2000, 3000), pic("b", 3000, 4500)], SLOTS.poster)?.url).toBe("a");
  });
  it("prefers a picture without writing, but not one that is too small", () => {
    expect(backdrop(pic("written", 3840, 2160, false), pic("plain", 1920, 1080, true))).toBe("plain");
    expect(backdrop(pic("written", 1920, 1080, false), pic("small", 1280, 720, true))).toBe("written");
  });
  it("does not take a strip for a large picture", () => {
    expect(isSharp({ width: 1900, height: 400 }, SLOTS.backdrop)).toBe(false);
    expect(isSharp({ width: 3360, height: 800 }, SLOTS.backdrop)).toBe(false);
    expect(isSharp({ width: 1920, height: 1080 }, SLOTS.backdrop)).toBe(true);
    expect(isSharp({ width: 1919, height: 1080 }, SLOTS.backdrop)).toBe(true);
    expect(isSharp({ width: 1900, height: 1080 }, SLOTS.backdrop)).toBe(false);
    expect(isSharp({ width: 999, height: 1500 }, SLOTS.poster)).toBe(false);
  });
});

/** What the services answer: a size is a picture, null is "not found", undefined
 *  is a service that cannot be reached. */
type Net = Record<string, unknown>;
const size = (width: number, height: number) => ({ width, height });
const SHOW = { anilist: 1, kitsu: 10, myanimelist: 100, imdb: "tt1", thetvdb: 5, themoviedb: 50, media: "TV", "themoviedb-season": 1, "thetvdb-season": 1 };
const LINKS = "relations.yuna.moe";
/** Answers that hold nothing. */
const EMPTY = { "kitsu.io": { data: [] }, "anilist.co": { data: { Page: { media: [] } } } };
const HUB = "https://images.metahub.space";
const TMDB = "https://image.tmdb.org/t/p";

let asked: string[] = [];
function network(net: Net) {
  asked = [];
  vi.stubGlobal("fetch", async (input: string | URL) => {
    const url = String(input);
    asked.push(url);
    const key = Object.keys(net).find((k) => url.includes(k));
    const answer = key ? net[key] : null;
    if (answer === undefined) throw new TypeError("network");
    if (answer === null) return new Response("not found", { status: 404 });
    const picture = answer as { width?: number; height?: number };
    return picture.width ? new Response(new Uint8Array(jpeg(picture.width, picture.height!))) : Response.json(answer);
  });
}

function stubStorage() {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  });
  vi.stubGlobal("window", { location: { href: "http://localhost/", hostname: "localhost" }, addEventListener: () => {}, setTimeout, clearTimeout });
}

beforeEach(() => {
  vi.resetModules();
  stubStorage();
});
afterEach(() => void vi.unstubAllGlobals());

const NO_KEYS = { tmdb: "", fanart: "" };
const search = async (kind: "poster" | "backdrop", id: string, keys = NO_KEYS) => (await import("./search")).search(kind, id, keys);

describe("the search without any key", () => {
  it("measures what the services have and takes the largest", async () => {
    network({
      [LINKS]: [SHOW],
      "kitsu.io": { data: [{ id: "10", attributes: { posterImage: { original: "https://k/o.jpg", large: "https://k/l.jpg" } } }] },
      "k/o.jpg": size(1400, 2000),
      "/poster/big/tt1": size(1000, 1500),
      "/background/big/tt1": size(1920, 1080),
    });
    const poster = await search("poster", "mal:100");
    expect(poster).toMatchObject({ picture: { url: "https://k/o.jpg", card: "https://k/l.jpg", width: 1400 }, complete: true });
    expect(poster.ids).toEqual(["mal:100", "kitsu:10", "anilist:1"]);
    expect((await search("backdrop", "mal:100")).picture?.url).toBe(`${HUB}/background/big/tt1/img`);
    // A large picture was there, so AniList, which allows few questions, was not asked.
    expect(asked.some((u) => u.includes("anilist.co"))).toBe(false);
  });
  it("gives a later season its own cover, not the one of the show", async () => {
    network({
      [LINKS]: [{ ...SHOW, "themoviedb-season": 2, "thetvdb-season": 2 }],
      "/poster/big/tt1": size(2000, 3000),
      "anilist.co": { data: { Page: { media: [{ id: 1, coverImage: { extraLarge: "https://a/xl.jpg" }, bannerImage: null }] } } },
      "a/xl.jpg": size(460, 650),
    });
    expect((await search("poster", "kitsu:10")).picture).toMatchObject({ url: "https://a/xl.jpg", width: 460 });
  });
  it("gives a film the poster of the film", async () => {
    network({ [LINKS]: [{ ...SHOW, media: "MOVIE", "themoviedb-season": 0, "thetvdb-season": 0 }], "/poster/big/tt1": size(2000, 3000) });
    expect((await search("poster", "kitsu:10")).picture?.width).toBe(2000);
  });
  it("does not pass off a small copy that was enlarged as the card's picture", async () => {
    network({
      [LINKS]: [{ kitsu: 10 }],
      "kitsu.io": { data: [{ id: "10", attributes: { posterImage: { original: "https://k/o.jpg", large: "https://k/l.jpg" } } }] },
      "k/o.jpg": size(225, 320),
    });
    expect((await search("poster", "kitsu:10")).picture).toMatchObject({ url: "https://k/o.jpg", card: undefined });
  });
  it("says when a service could not be asked", async () => {
    network({ [LINKS]: undefined, "kitsu.io": undefined });
    expect(await search("poster", "kitsu:10")).toEqual({ ids: ["kitsu:10"], picture: null, complete: false });
  });
});

describe("the search with keys", () => {
  const keys = { tmdb: "k", fanart: "" };
  const image = (file_path: string, width: number, height: number, iso_639_1: string | null, vote_average = 0) => ({ file_path, width, height, iso_639_1, vote_average });

  it("takes TMDB's backdrop without writing", async () => {
    network({
      [LINKS]: [SHOW],
      "tv/50/images": { backdrops: [image("/written.jpg", 3840, 2160, "en", 9), image("/plain.jpg", 3840, 2160, null, 5), image("/small.jpg", 1280, 720, null, 8)] },
      "/background/big/tt1": size(3840, 2160),
    });
    expect((await search("backdrop", "kitsu:10", keys)).picture?.url).toBe(`${TMDB}/original/plain.jpg`);
  });
  it("takes the poster in the language set for pictures, and the season's own", async () => {
    const posters = [image("/ja.jpg", 2000, 3000, "ja", 9), image("/en.jpg", 2000, 3000, "en", 5), image("/en-small.jpg", 500, 750, "en", 9)];
    network({ [LINKS]: [SHOW], "tv/50/images": { posters } });
    expect((await search("poster", "kitsu:10", keys)).picture).toMatchObject({ url: `${TMDB}/original/en.jpg`, card: `${TMDB}/w500/en.jpg` });

    vi.resetModules();
    network({ [LINKS]: [{ ...SHOW, "themoviedb-season": 3 }], "tv/50/season/3/images": { posters: [image("/s3.jpg", 1000, 1500, "en")] }, "tv/50/images": { posters } });
    expect((await search("poster", "kitsu:10", keys)).picture?.url).toBe(`${TMDB}/original/s3.jpg`);
  });
  it("goes on to the others when TMDB cannot be reached, and says so", async () => {
    network({ [LINKS]: [SHOW], "api.themoviedb.org": undefined, "/background/big/tt1": size(1920, 1080) });
    expect(await search("backdrop", "kitsu:10", keys)).toMatchObject({ picture: { width: 1920 }, complete: false });
  });
  it("takes fanart.tv's best liked picture without writing", async () => {
    network({
      [LINKS]: [SHOW],
      "webservice.fanart.tv/v3/tv/5": {
        showbackground: [
          { url: "https://f/en.jpg", lang: "en", likes: "9" },
          { url: "https://f/few.jpg", lang: "", likes: "1" },
          { url: "https://f/many.jpg", lang: "00", likes: "4" },
        ],
      },
      "f/many.jpg": size(1920, 1080),
      "/background/big/tt1": size(1920, 1080),
    });
    expect((await search("backdrop", "kitsu:10", { tmdb: "", fanart: "k" })).picture?.url).toBe("https://f/many.jpg");
  });
});

describe("a title whose entry at TMDB has too little", () => {
  const keys = { tmdb: "k", fanart: "" };
  const wide = (file_path: string) => ({ file_path, width: 3840, height: 2160, iso_639_1: null });
  const listed = (type: string, name: string) => ({ meta: { id: "kitsu:10", type, name, releaseInfo: "2019-2020" } });
  const net = (type: string, name: string, results: unknown[]) => ({
    [LINKS]: [SHOW], ...EMPTY, "strem.fun": listed(type, name),
    "tv/50/images": { backdrops: [] }, "tv/77/images": { backdrops: [wide("/its.jpg")] }, "movie/77/images": { backdrops: [wide("/film.jpg")] },
    "search/tv": { results }, "search/movie": { results },
  });
  it("is looked for by its name", async () => {
    network(net("series", "One Show", [{ id: 77, name: "One Show!", genre_ids: [16] }]));
    expect((await search("backdrop", "kitsu:10", keys)).picture?.url).toBe(`${TMDB}/original/its.jpg`);
    vi.resetModules();
    network(net("movie", "One Film", [{ id: 77, title: "One Film", genre_ids: [16] }]));
    expect((await search("backdrop", "kitsu:10", keys)).picture?.url).toBe(`${TMDB}/original/film.jpg`);
  });
  it("does not get the picture of another one with a name like it", async () => {
    network(net("series", "One Show", [{ id: 77, name: "One Show and the Rest", genre_ids: [16] }]));
    expect((await search("backdrop", "kitsu:10", keys)).picture).toBeNull();
    vi.resetModules();
    network(net("series", "One Show", [{ id: 77, name: "One Show", genre_ids: [18] }]));
    expect((await search("backdrop", "kitsu:10", keys)).picture).toBeNull();
  });
});

describe("what is kept", () => {
  const wait = () => new Promise((r) => setTimeout(r, 300));
  const art = () => import("./index");
  const kept = async (kind: "poster" | "backdrop", id: string) => (await import("./kept")).readChoice(kind, id);

  it("is one picture under every id of the title, searched once, also after a restart", async () => {
    network({ [LINKS]: [SHOW], "/background/big/tt1": size(1920, 1080) });
    await (await art()).findArt("backdrop", "mal:100");
    expect((await kept("backdrop", "kitsu:10"))?.url).toBe(`${HUB}/background/big/tt1/img`);
    await wait();

    vi.resetModules();
    network({});
    const { findArt, titleBackdrop } = await art();
    await findArt("backdrop", "anilist:1");
    expect(await titleBackdrop({ id: "kitsu:10", type: "series", name: "", background: "https://k/strip.jpg" })).toBe(`${HUB}/background/big/tt1/img`);
    expect(asked).toEqual([]);
  });
  it("is not given up for less while a service is away", async () => {
    const good = { url: "https://image.tmdb.org/t/p/original/good.jpg", sharp: true, at: Date.now() - 1000, keys: "tmdb ar" };
    for (const [kind, less] of [["backdrop", { "/background/big/tt1": size(1280, 720) }], ["poster", { "/poster/big/tt1": size(460, 690) }]] as const) {
      // The key is gone, so the picture is looked for again, and AniList does not answer.
      (await import("./kept")).keepChoice(kind, ["kitsu:10"], good);
      network({ [LINKS]: [SHOW], ...EMPTY, ...less, "anilist.co": undefined });
      await (await art()).findArt(kind, "kitsu:10");
      expect((await kept(kind, "kitsu:10"))?.url).toBe(good.url);
      // Every one of them has answered: now it is known that there is nothing better.
      vi.resetModules();
      (await import("./kept")).keepChoice(kind, ["kitsu:10"], good);
      network({ [LINKS]: [SHOW], ...EMPTY, ...less });
      await (await art()).findArt(kind, "kitsu:10");
      expect((await kept(kind, "kitsu:10"))?.url).not.toBe(good.url);
      vi.resetModules();
    }
  });
  it("is given up while a service is away when it is gone, or too small for the card", async () => {
    const less = { [LINKS]: [SHOW], ...EMPTY, "/poster/big/tt1": size(640, 960), "anilist.co": undefined };
    const old = Date.now() - 91 * 86_400_000;
    (await import("./kept")).keepChoice("poster", ["kitsu:10"], { url: "https://gone.test/p.jpg", sharp: true, at: old, keys: "" });
    network(less);
    await (await art()).findArt("poster", "kitsu:10");
    expect((await kept("poster", "kitsu:10"))?.url).toContain("/poster/big/tt1");
    vi.resetModules();
    (await import("./kept")).keepChoice("card", ["kitsu:10"], { url: "https://small.test/p.jpg", sharp: true, narrow: 250, need: 240, at: Date.now() - 1000, keys: "" });
    await (await art()).findArt("card", "kitsu:10", 700);
    expect((await import("./kept")).readChoice("card", "kitsu:10")?.url).toContain("/poster/big/tt1");
  });
  it("is never a backdrop that would have to be enlarged", async () => {
    network({ [LINKS]: [SHOW], "/background/big/tt1": size(1280, 720), ...EMPTY });
    const { titleBackdrop, hasBackdrop } = await art();
    const show = { id: "kitsu:10", type: "series" as const, name: "", background: "https://k/strip.jpg" };
    expect(await titleBackdrop(show)).toBeUndefined();
    const url = `${HUB}/background/big/tt1/img`;
    expect(await kept("backdrop", "kitsu:10")).toMatchObject({ url: null, sharp: false, part: { url, width: 1280, height: 720 } });
    // It is drawn at its own size, and is large enough for a tile, not for a banner.
    expect(await titleBackdrop(show, true)).toBe(url);
    expect(hasBackdrop(show)).toBe(false);
  });
  it("takes no strip and nothing under 1280 for a part of the page", async () => {
    network({ [LINKS]: [SHOW], "/background/big/tt1": size(1200, 675), "kitsu.io": { data: [{ id: "10", attributes: { coverImage: { original: "https://k/strip.jpg" } } }] }, "k/strip.jpg": size(1900, 400), "anilist.co": EMPTY["anilist.co"] });
    await (await art()).findArt("backdrop", "kitsu:10");
    expect(await kept("backdrop", "kitsu:10")).toMatchObject({ url: null, part: null });
  });
  it("takes one that lost a line at its edge for a whole one", async () => {
    network({ [LINKS]: [SHOW], "/background/big/tt1": size(1919, 1080) });
    await (await art()).findArt("backdrop", "kitsu:10");
    expect(await kept("backdrop", "kitsu:10")).toMatchObject({ sharp: true });
  });
  it("searches again what was kept before there were parts of a page", async () => {
    network({ [LINKS]: [SHOW], "/background/big/tt1": size(1280, 720), ...EMPTY });
    const { keepChoice } = await import("./kept");
    keepChoice("backdrop", ["kitsu:10"], { url: null, sharp: false, at: Date.now(), keys: "" });
    const { findArt } = await art();
    await findArt("backdrop", "kitsu:10");
    expect((await kept("backdrop", "kitsu:10"))?.part?.width).toBe(1280);
    const before = asked.length;
    await findArt("backdrop", "kitsu:10");
    expect(asked).toHaveLength(before);
  });
  it("shows what there is when a service was away, and asks again", async () => {
    const services = { [LINKS]: [SHOW], "/background/big/tt1": size(1280, 720), ...EMPTY };
    network({ ...services, "anilist.co": undefined });
    const { findArt, backdropKnown, hasBackdrop } = await art();
    const show = { id: "kitsu:10", type: "series" as const, name: "" };
    await findArt("backdrop", "kitsu:10");
    expect(await kept("backdrop", "kitsu:10")).toMatchObject({ url: null, part: { width: 1280 }, at: 0 });
    // That says nothing about whether it can stand in a banner.
    expect([backdropKnown(show), hasBackdrop(show)]).toEqual([false, true]);
    vi.useFakeTimers({ now: Date.now() + 4000, toFake: ["Date"] });
    network(services);
    await findArt("backdrop", "kitsu:10");
    vi.useRealTimers();
    expect((await kept("backdrop", "kitsu:10"))?.at).toBeGreaterThan(0);
  });
  it("is nothing when the network was away: the title is searched again later", async () => {
    network({ [LINKS]: undefined, "kitsu.io": undefined, "strem.fun": undefined, "ani.zip": undefined, "anilist.co": undefined });
    await (await art()).findArt("backdrop", "kitsu:10");
    expect(await kept("backdrop", "kitsu:10")).toBeNull();
  });
  it.each(["strem.fun", "ani.zip", "anilist.co"])("is nothing either when only %s was away", async (host) => {
    network({ [LINKS]: [SHOW], ...EMPTY, [host]: undefined });
    await (await art()).findArt("backdrop", "kitsu:10");
    expect(await kept("backdrop", "kitsu:10")).toBeNull();
  });
  it("does not wait for a service that lets one wait", async () => {
    network({ [LINKS]: [SHOW], ...EMPTY, "/poster/big/tt1": size(460, 690), "kitsu.io": { data: [] } });
    const answer = fetch;
    vi.stubGlobal("fetch", (url: string) => (String(url).includes("anilist.co") ? new Promise(() => {}) : answer(url)));
    vi.useFakeTimers();
    const found = (await art()).findArt("poster", "kitsu:10");
    await vi.advanceTimersByTimeAsync(4500);
    await found;
    vi.useRealTimers();
    expect(await kept("poster", "kitsu:10")).toMatchObject({ url: `${HUB}/poster/big/tt1/img`, at: 0 });
  });
  it("goes when there are too many, those first that were not looked at since the start", async () => {
    const choice = { url: "a.jpg", sharp: true, at: Date.now(), keys: "" };
    const { keepChoice, readChoice } = await import("./kept");
    for (let i = 0; i < 800; i++) keepChoice("poster", [`kitsu:${i}`, `mal:${i}`], choice);
    expect(readChoice("poster", "mal:0")).toEqual(choice);
    for (let i = 800; i < 810; i++) keepChoice("poster", [`kitsu:${i}`], choice);
    expect([0, 1, 9, 10, 11].map((i) => !!readChoice("poster", `mal:${i}`))).toEqual([true, false, false, false, true]);
  });
  it("does not touch titles that are not anime, nor a picture the user has pinned", async () => {
    network({});
    const { titleBackdrop } = await art();
    expect(await titleBackdrop({ id: "tmdb:tv:1", type: "series", name: "", background: `${TMDB}/w780/a.jpg` })).toBe(`${TMDB}/w780/a.jpg`);
    (await import("@/lib/title-backdrop")).setTitleBackdrop("kitsu:10", "https://mine/pinned.jpg");
    expect(await titleBackdrop({ id: "kitsu:10", type: "series", name: "" })).toBe("https://mine/pinned.jpg");
    expect(asked).toEqual([]);
  });
});

describe("a card that its list's picture is too small for", () => {
  const art = () => import("./index");
  const kitsu = (n: number, original: string) => ({ id: String(n), attributes: { posterImage: { original, large: `https://k/large${n}.jpg` } } });
  const link = (n: number) => ({ kitsu: n, anilist: n + 100, media: "TV" });

  it("asks with the whole row, once for the links and once for the pictures", async () => {
    network({
      [LINKS]: [link(1), link(2), link(3)],
      "kitsu.io": { data: [1, 2, 3].map((n) => kitsu(n, `https://k/whole${n}.jpg`)) },
      "k/whole": size(1400, 2000),
    });
    const { findArt, ownPoster } = await art();
    await Promise.all([101, 102, 103].map((n) => findArt("card", `anilist:${n}`, 504)));
    expect(asked.filter((u) => !u.includes("k/whole"))).toHaveLength(2);
    expect(asked).toHaveLength(5);
    // The copy for cards where it fills the card, the whole picture where it does not.
    expect(ownPoster("anilist:102", 504, 460)).toBe("https://k/large2.jpg");
    expect(ownPoster("anilist:102", 700, 460)).toBe("https://k/whole2.jpg");
    await findArt("card", "anilist:102", 504);
    expect(asked).toHaveLength(5);
  });
  it("keeps what it has when there is nothing that is really larger", async () => {
    network({ [LINKS]: [link(1)], "kitsu.io": { data: [kitsu(1, "https://k/whole1.jpg")] }, "k/whole": size(470, 660), "anilist.co": EMPTY["anilist.co"] });
    const { findArt, ownPoster } = await art();
    await findArt("card", "anilist:101", 504);
    expect(ownPoster("anilist:101", 504, 460)).toBeUndefined();
    expect(ownPoster("anilist:101", 504, 230)).toBe("https://k/whole1.jpg");
  });
  it("asks again when it is on a larger screen", async () => {
    network({ [LINKS]: [link(1)], "kitsu.io": { data: [kitsu(1, "https://k/whole1.jpg")] }, "k/whole": size(480, 680), "anilist.co": EMPTY["anilist.co"] });
    const { findArt } = await art();
    await findArt("card", "anilist:101", 450);
    const before = asked.length;
    await findArt("card", "anilist:101", 440);
    expect(asked).toHaveLength(before);
    await findArt("card", "anilist:101", 520);
    expect(asked.length).toBeGreaterThan(before);
  });
});

describe("MyAnimeList's lists", () => {
  const art = () => import("./index");
  it("do not pass a poster off as a wide picture", async () => {
    network({ "api.jikan.moe": { data: [{ mal_id: 100, title: "A", type: "TV", images: { jpg: { large_image_url: "https://cdn.myanimelist.net/a.jpg" } } }] }, [LINKS]: { kitsu: 10 } });
    const { jikanQuery } = await import("@/lib/providers/jikan");
    const [meta] = await jikanQuery("top/anime", {});
    expect(meta).toMatchObject({ poster: "https://cdn.myanimelist.net/a.jpg" });
    expect(meta.background).toBeUndefined();
    expect((await art()).hasBackdrop(meta)).toBe(true);
  });
});
