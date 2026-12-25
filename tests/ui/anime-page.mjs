// The anime page while MyAnimeList's service cannot be reached: AniList gives the
// lists, one after the other, and the banner is there soon, keeps the anime on
// screen while more arrive, and never shows a story in English.
//   refused  the service answers with an error at once
//   stuck    it never answers
//   bare     as "refused", and no anime has a wide picture: the posters stand in
//
//   node tests/ui/anime-page.mjs [part]
import { fakeNetwork, png } from "./fake-network.mjs";
import { open } from "./harness.mjs";

const only = process.argv[2];
const FIRST_MS = 14_000; // how long a slide stays
const ENGLISH = "An old lighthouse keeper finds a letter that was never meant for anyone, and leaves the harbor.";
const ARABIC = "ترجمة: حارس منارة عجوز يجد رسالة لم تُكتب لأحد، فيترك الميناء.";
const json = (data) => ({ status: 200, contentType: "application/json", body: JSON.stringify(data) });
const wait = (ms) => new Promise((done) => setTimeout(done, ms).unref());
let bad = 0;
const check = (what, ok, more = "") => {
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${more === "" ? "" : `  (${more})`}`);
};

const wide = png(1920, 1080, (x, y) => [40 + x * 120, 90 + y * 60, 150, 255]);
const work = (id) => ({
  id, idMal: id, type: "ANIME", format: "TV", episodes: 12, averageScore: 95 - (id % 30), seasonYear: 2015 + (id % 10), genres: ["Action", "Drama"],
  title: { english: `Harbor Story ${id}`, romaji: `Minato Monogatari ${id}`, userPreferred: `Harbor Story ${id}` }, description: `${id}: ${ENGLISH}`,
  coverImage: { extraLarge: `https://pics.test/poster/${id}.png` }, bannerImage: null,
});

function network(part) {
  const net = fakeNetwork();
  let lists = 0;
  net.fail = (url) => url.includes("api.jikan.moe");
  net.delay = (url) => (url.includes("api.jikan.moe") && part === "stuck" ? 120_000 : url.includes("translate.googleapis.com") ? 1200 : 0);
  net.extra = async (address, req) => {
    const url = new URL(address);
    if (url.hostname === "translate.googleapis.com") return json([[[ARABIC, url.searchParams.get("q")]]]);
    if (url.hostname === "graphql.anilist.co") {
      const { query, variables } = JSON.parse(req.body);
      if (!/\$sort/.test(query)) return json({ data: { Page: { media: [] }, Media: null } });
      // Every list is another one and comes later than the one before.
      const n = lists++;
      await wait(300 + n * 700);
      return json({ data: { Page: { media: Array.from({ length: variables.perPage ?? 30 }, (_, i) => work(700_000 + n * 40 + i)) } } });
    }
    if (url.hostname === "relations.yuna.moe" && req.method === "POST") return json(JSON.parse(req.body).map((q) => ({ ...q, kitsu: Object.values(q)[0], anilist: Object.values(q)[0] })));
    if (part !== "bare" && /^kitsu\.(io|app)$/.test(url.hostname)) {
      const ids = (url.searchParams.get("filter[id]") ?? "").split(",").filter(Boolean);
      return json({ data: ids.map((id) => ({ id, type: "anime", attributes: { posterImage: null, coverImage: { original: `https://pics.test/wide/${id}.png` } } })) });
    }
    if (url.pathname.startsWith("/wide/")) return { status: 200, contentType: "image/png", body: wide };
    return null;
  };
  return net;
}

/** Notes what stands in the banner in every frame. */
function watch() {
  const seen = (window.__seen = { names: [], stories: new Set(), empty: 0, moved: [], from: performance.now() });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      // The gleam that runs over a place still waiting for its poster: a pseudo
      // element (no node), which is there to move.
      const gleam = (r) => document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.classList.contains("harbor-loading");
      if (e.sources.length && e.sources.every((s) => !s.node && gleam(s.currentRect))) continue;
      const what = (e.sources ?? []).slice(0, 3).map((s) => `${(s.node?.textContent ?? "").trim().slice(0, 30) || s.node?.className || s.node?.nodeName} ${[s.previousRect, s.currentRect].map((r) => `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`).join(" → ")}`);
      if (!e.hadRecentInput) seen.moved.push({ value: e.value, at: Math.round(e.startTime - seen.from), what: what.join("; ") });
    }
  }).observe({ type: "layout-shift", buffered: false });
  const look = () => {
    const slide = [...document.querySelectorAll("main h1")].find((h) => h.checkVisibility() && !h.closest("[inert]"));
    if (slide) {
      const box = slide.closest(".flex-col");
      const picture = [...document.querySelectorAll('main section [aria-hidden="false"] img')].some((i) => i.complete && i.naturalWidth >= 1280);
      const last = seen.names.at(-1);
      const name = slide.textContent;
      if (last?.name !== name) seen.names.push({ name, at: Math.round(performance.now() - seen.from), picture: null });
      if (picture && seen.names.at(-1).picture === null) seen.names.at(-1).picture = Math.round(performance.now() - seen.from);
      for (const p of box.querySelectorAll("p")) if (p.textContent.trim()) seen.stories.add(p.textContent.trim());
    }
    if (!slide && seen.names.length) seen.empty++;
    requestAnimationFrame(look);
  };
  look();
}

for (const part of ["refused", "stuck", "bare"]) {
  if (only && only !== part) continue;
  const net = network(part);
  const app = await open({ width: 1440, height: 900, route: net.route, settings: {}, steady: true });
  await app.page.waitForFunction(() => window.harbor?.navigate);
  await app.show({ kind: "anime" });
  await app.page.evaluate(watch);
  await app.page.waitForTimeout(FIRST_MS + 12_000);
  if (process.env.SHOTS) await app.page.screenshot({ path: `${process.env.SHOTS}/anime-page-${part}.png` });
  const { names, stories, empty, moved, picks } = await app.page.evaluate(() => ({ ...window.__seen, stories: [...window.__seen.stories], picks: document.querySelectorAll('main [data-scroll-key="anime:topPicks"] img, main section img').length }));
  const [first, second] = names;
  const soon = part === "stuck" ? 11_000 : 6_000;
  check(`${part}: the banner has a title and its picture`, part === "bare" ? first?.at < soon : first?.picture != null && first.picture < soon, `${first?.at} ms, picture ${first?.picture} ms`);
  check(`${part}: it stays until its time is over while lists arrive`, !second || second.at - first.at > FIRST_MS - 1500, names.map((n) => `${n.name} ${n.at}`).join(" | "));
  check(`${part}: it is never emptied again`, empty === 0, `${empty} frames`);
  check(`${part}: the story comes, and never in English`, stories.length > 0 && stories.every((s) => !/keeper/.test(s)), stories[0]?.slice(0, 60));
  check(`${part}: there are picks under it`, picks > 4, picks);
  const sum = moved.reduce((n, m) => n + m.value, 0);
  // What is left is not seen: a name that takes two lines comes in, and the empty
  // box around it counts as moved (0.018).
  check(`${part}: nothing jumps`, sum < 0.03, `${sum.toFixed(4)}${moved.sort((a, b) => b.value - a.value).slice(0, 3).map((m) => ` | ${m.at} ms ${m.value.toFixed(3)}: ${m.what}`).join("")}`);
  await app.close();
}
process.exit(bad ? 1 : 0);
