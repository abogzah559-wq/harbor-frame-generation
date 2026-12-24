// Letterboxd without a password: what an older version left of a sign-in is
// deleted, nothing of it is sent any more, and the public lists stay.
//
//   pnpm build && node tests/ui/letterboxd.mjs [folder for screenshots]
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { open, CURRENT } from "./harness.mjs";
import { fakeNetwork } from "./fake-network.mjs";
import { leftInEnglish } from "./english.mjs";

const shots = process.argv[2];
if (shots) await mkdir(shots, { recursive: true });
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail && !ok ? `  (${detail})` : ""}`);
};
const answer = (body, contentType = "application/json") => ({ status: 200, contentType, body: typeof body === "string" ? body : JSON.stringify(body) });
const review = (who) => `<article class="production-viewing"><a class="avatar" href="/${who}/"></a><span class="displayname">${who}</span><div class="js-review-body">review of ${who}</div></article>`;

const SECRET = "secret-token";
const MEMBER = "0123456789abcdef".repeat(2);
/** What boost-17 kept of a sign-in, with the rows of the home screen it read. */
const SIGN_IN = {
  "harbor.letterboxd.session.v1": JSON.stringify({ userToken: SECRET, userId: MEMBER, username: "viewer", displayName: null, loginAt: 1 }),
  "harbor.home.rows.v1:letterboxd": JSON.stringify({ scope: `["p1","full","viewer","${MEMBER}"]`, rows: [], hero: [] }),
};
const ROWS = "harbor.home.rows.v1:letterboxd-public";
const config = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const ids = ["letterboxd-diary", "letterboxd-watchlist", "letterboxd-popular", "letterboxd-friends", "letterboxd-recommended"];
const net = fakeNetwork();
const sent = [];
const pages = []; // of letterboxd.com
net.extra = (u, req) => {
  const url = new URL(u);
  if (url.hostname === "api.stremboxd.com") {
    sent.push(`${req.method} ${url.pathname} ${JSON.stringify(req.headers ?? {})} ${req.body ?? ""}`);
    if (url.pathname.endsWith("/manifest.json")) return answer({ id: "community.stremboxd", name: "Stremboxd", types: ["movie"], resources: ["catalog"], catalogs: [] });
    const id = url.pathname.match(/\/catalog\/movie\/([\w-]+)/)?.[1];
    return answer({ metas: Array.from({ length: 12 }, (_, i) => ({ id: `tt77${ids.indexOf(id)}${i}00`, type: "movie", name: `${id} ${i}`, poster: `https://pics.test/poster/${400 + i}.png` })) });
  }
  if (url.hostname === "letterboxd.com") {
    pages.push(url.pathname);
    const friends = url.pathname.startsWith("/viewer/friends/film/the-film/");
    return answer(`<html><body><a href="https://letterboxd.com/film/the-film/">x</a>${review(friends ? "friend" : "stranger")}</body></html>`, "text/html");
  }
  return null;
};

const app = await open({
  width: 1600,
  height: 1400,
  route: net.route,
  storage: { ...net.signedIn, ...SIGN_IN },
  settings: {
    ...CURRENT,
    tmdbKey: "test",
    letterboxd: { enabled: true, mode: "full", username: "viewer", encodedConfig: config({ u: "somebody", c: { popular: true, top250: true }, l: [], r: true }), selectedCatalogs: ids, hiddenCatalogs: ["letterboxd-diary"], catalogOrder: [], showRatingsOnPosters: true, listRefs: [] },
  },
});
const { page } = app;
const shot = (name) => shots && page.screenshot({ path: join(shots, `${name}.png`) });

await page.waitForFunction((k) => localStorage.getItem(k), ROWS, { timeout: 20_000 }).catch(() => {});
const rows = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}").rows?.map((r) => r.key) ?? [], ROWS);
check("home shows the public lists, and only those", rows.join(" ") === "letterboxd-letterboxd-watchlist letterboxd-letterboxd-popular", rows.join(" "));
const left = () => page.evaluate((words) => Object.keys(localStorage).filter((k) => words.some((w) => localStorage.getItem(k).includes(w))), [SECRET, MEMBER]);
check("nothing is left of the saved sign-in", (await left()).length === 0, (await left()).join(" "));

await app.goto("settings");
await page.evaluate(() => [...document.querySelectorAll("nav button")].find((b) => b.textContent.includes("Letterboxd")).click());
await page.waitForTimeout(600);
await shot("settings");
// the home screen stays alive under the settings and has a <main> of its own
const { fields, text } = await page.evaluate(() => {
  const main = document.querySelector("nav.bg-surface").parentElement.querySelector("main");
  return { fields: [...main.querySelectorAll("input")].map((i) => `${i.type}:${i.value}`), text: main.innerText };
});
check("settings ask for the name, not for a password", fields.includes("text:viewer") && !fields.some((f) => f.startsWith("password")), fields.join(" "));
check("and offer no list that needs the sign-in", text.includes("قائمة المشاهدة") && !/يوميات|مقترح لك|الوضع الكامل/.test(text), text.slice(0, 300));
const english = await leftInEnglish(page);
check("all of it in Arabic", english.length === 0, english.join(", "));

const film = { id: "tt0000101", type: "movie", name: "The Film", releaseInfo: "2024", poster: "https://pics.test/poster/101.png", background: "https://pics.test/final/101.png" };
await app.show({ kind: "meta", meta: film });
const reviews = page.getByText("review of stranger");
await reviews.waitFor({ state: "attached", timeout: 15_000 }).catch(() => {});
check("a film shows its reviews", (await reviews.count()) === 1);
await page.getByRole("button", { name: "الأصدقاء" }).first().click({ timeout: 5000 }).catch(() => {});
await page.waitForTimeout(300);
check("and those of friends, by the name alone", (await page.getByText("review of friend").count()) === 1);
await page.getByText("review of friend").first().scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
await shot("film");
check("with one request each", pages.join(" ") === "/imdb/tt0000101/ /viewer/friends/film/the-film/reviews/", pages.join(" "));
await app.show({ kind: "meta", meta: { ...film, id: "tt0000202", type: "series", name: "The Series" } });
await page.waitForTimeout(1500);
check("and none for a series, which shows no reviews", pages.length === 2, pages.join(" "));

const asked = new Set(sent.map((s) => s.match(/^GET \/([\w-]+)\/(?:manifest|catalog)/)?.[1]));
check(
  "the lists of the viewer's name were asked for, and nothing else",
  asked.size === 1 && [...asked][0] === config({ u: "viewer", c: { popular: true, top250: false, watchlist: true }, l: [], r: true }),
  sent.map((s) => s.slice(0, 200)).join("\n"),
);
check("nothing of the sign-in was sent", !sent.some((s) => /\/auth\/|\/stremio\/|\/action\//.test(s) || s.includes(SECRET) || s.includes(MEMBER)), sent.join("\n"));
const errors = app.errors.filter((e) => e.startsWith("pageerror"));
check("no script errors", errors.length === 0, errors.join(" | "));
await app.close();

console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);
