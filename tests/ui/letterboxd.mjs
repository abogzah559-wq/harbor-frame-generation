// Letterboxd: film pages show the reviews of letterboxd.com. Harbor makes no
// address of Stremboxd by itself and keeps nothing of what it once had from it;
// an address of one's own, pasted in Addons, works like any other addon.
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
/** What boost-17 kept of a sign-in, and boost-18 of the public lists. */
const OLD = {
  "harbor.letterboxd.session.v1": JSON.stringify({ userToken: SECRET, userId: MEMBER, username: "viewer", displayName: null, loginAt: 1 }),
  "harbor.home.rows.v1:letterboxd": JSON.stringify({ scope: `["p1","full","viewer","${MEMBER}"]`, rows: [], hero: [] }),
  "harbor.home.rows.v1:letterboxd-public": JSON.stringify({ scope: "x", rows: [{ key: "letterboxd-letterboxd-watchlist", type: "movie", name: "Old row", metas: [] }], hero: [] }),
};
const net = fakeNetwork();
const sent = []; // to Stremboxd
const pages = []; // of letterboxd.com
let account = []; // the addons of the Stremio account
net.extra = (u, req) => {
  const url = new URL(u);
  if (url.hostname.endsWith("stremboxd.com")) {
    sent.push(`${req.method} ${url.pathname}`);
    if (url.pathname.endsWith("/manifest.json")) {
      return answer({ id: "community.stremboxd", version: "1.0.0", name: "Stremboxd", description: "Lists", types: ["movie"], resources: ["catalog"], idPrefixes: ["tt"], catalogs: [{ type: "movie", id: "letterboxd-liked", name: "Liked Films" }] });
    }
    return answer({ metas: Array.from({ length: 12 }, (_, i) => ({ id: `tt77${i}00`, type: "movie", name: `Liked ${i}`, poster: `https://pics.test/poster/${400 + i}.png` })) });
  }
  if (url.hostname === "letterboxd.com") {
    pages.push(url.pathname);
    const friends = url.pathname.match(/^\/(\w+)\/friends\/film\/the-film\//)?.[1];
    return answer(`<html><body><a href="https://letterboxd.com/film/the-film/">x</a>${review(friends ? `friend of ${friends}` : "stranger")}</body></html>`, "text/html");
  }
  if (url.pathname.endsWith("addonCollectionSet")) account = JSON.parse(req.body).addons;
  if (url.pathname.endsWith("addonCollectionGet")) return answer({ result: { addons: account } });
  return null;
};

const ids = ["letterboxd-diary", "letterboxd-watchlist", "letterboxd-popular"];
const app = await open({
  width: 1600,
  height: 1400,
  route: net.route,
  storage: { ...net.signedIn, ...OLD, "harbor.library.tab": "letterboxd" },
  settings: {
    ...CURRENT,
    tmdbKey: "test",
    letterboxd: { enabled: true, mode: "full", username: "viewer", encodedConfig: "abc", selectedCatalogs: ids, hiddenCatalogs: [], catalogOrder: [], showRatingsOnPosters: true, listRefs: [] },
  },
});
const { page } = app;
const shot = (name) => shots && page.screenshot({ path: join(shots, `${name}.png`) });
const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem("harbor.settings")).letterboxd);

await page.waitForFunction(() => window.harbor?.navigate && document.querySelector("[data-scroll-anchor]"), null, { timeout: 20_000 }).catch(() => {});
const left = await page.evaluate(([names, words]) => Object.keys(localStorage).filter((k) => names.includes(k) || words.some((w) => localStorage.getItem(k).includes(w))), [Object.keys(OLD), [SECRET, MEMBER]]);
check("nothing is left of the sign-in and the lists", left.length === 0, left.join(" "));
for (const where of ["movies", "discover", "library"]) {
  await app.goto(where);
  await page.waitForTimeout(700);
}
await shot("library");
check("no page asks Stremboxd for anything", sent.length === 0, sent.join(" | "));

const settings = async () => {
  await app.goto("settings");
  await page.evaluate(() => [...document.querySelectorAll("nav button")].find((b) => b.textContent.includes("Letterboxd")).click());
  await page.waitForTimeout(600);
};
await settings();
await shot("settings");
// the home screen stays alive under the settings and has a <main> of its own
const fields = await page.evaluate(() => {
  const main = document.querySelector("nav.bg-surface").parentElement.querySelector("main");
  return [...main.querySelectorAll("input")].map((i) => `${i.type}:${i.value}`);
});
check("settings ask for the name alone", fields.join(" ") === "text:viewer", fields.join(" "));
const english = await leftInEnglish(page);
check("all of it in Arabic", english.length === 0, english.join(", "));

const film = { id: "tt0000101", type: "movie", name: "The Film", releaseInfo: "2024", poster: "https://pics.test/poster/101.png", background: "https://pics.test/final/101.png" };
const strangers = page.getByText("review of stranger");
const friendsButton = page.getByRole("button", { name: "الأصدقاء" });
const show = async (meta) => {
  await app.goto("home"); // a title opens on top of it
  await app.show({ kind: "meta", meta });
};
await show(film);
await strangers.waitFor({ state: "attached", timeout: 15_000 }).catch(() => {});
check("a film shows its reviews", (await strangers.count()) === 1);
await friendsButton.first().click({ timeout: 5000 }).catch(() => {});
await page.waitForTimeout(300);
check("and those of friends, by the name alone", (await page.getByText("review of friend of viewer").count()) === 1);
await page.getByText("review of friend").first().scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
await shot("film");
check("with one request each", pages.join(" ") === "/imdb/tt0000101/ /viewer/friends/film/the-film/reviews/", `asked: ${pages.join(" ")}`);
await show({ ...film, id: "tt0000202", type: "series", name: "The Series" });
await page.waitForTimeout(1500);
check("and none for a series, which shows no reviews", pages.length === 2, `asked: ${pages.join(" ")}`);

await settings();
const name = page.locator("#letterboxd-username");
await name.fill("https://letterboxd.com/another/");
await page.waitForTimeout(1000);
check("the address of a profile is taken as its name", (await name.inputValue()) === "another" && (await stored()).username === "another", JSON.stringify(await stored()));
check("and only the switch and the name are kept", Object.keys(await stored()).sort().join() === "enabled,username", JSON.stringify(await stored()));
await name.fill("https://");
await page.waitForTimeout(1000);
await name.pressSequentially("letterboxd.com/third");
await page.waitForTimeout(1000);
check("a pause in the middle of the address does no harm", (await stored()).username === "third", JSON.stringify(await stored()));
// Another section at once closes this one: what was typed is saved all the same.
// Without the mouse, which would take the focus away and save it before.
await name.fill("");
await page.evaluate(() => [...document.querySelectorAll("nav button")].find((b) => b.textContent.includes("Trakt")).click());
await page.waitForTimeout(200);
check("a name typed just before leaving is saved", (await name.count()) === 0 && (await stored()).username === "", JSON.stringify(await stored()));
await show({ ...film, id: "tt0000303" });
await strangers.waitFor({ state: "attached", timeout: 15_000 }).catch(() => {});
await page.waitForTimeout(500);
check("without a name there are reviews, and no friends", (await stored()).username === "" && (await strangers.count()) === 1 && (await friendsButton.count()) === 0 && !pages.slice(-1)[0].includes("friends"), `asked: ${pages.join(" ")}`);

const mine = "https://api.stremboxd.com/my-own-address";
await app.goto("addons");
await page.getByPlaceholder(/الصق رابط الإضافة/).first().fill(`${mine}/manifest.json`, { timeout: 5000 });
await page.keyboard.press("Enter");
await page.waitForTimeout(1200);
await shot("paste");
await page.getByRole("button", { name: /^(تثبيت|ثبّت)/ }).last().click({ timeout: 8000 }).catch((e) => console.log(String(e).slice(0, 200)));
await page.waitForTimeout(1500);
await shot("installed");
check("an address of one's own can be installed", account.some((a) => a.transportUrl === `${mine}/manifest.json`), JSON.stringify(account).slice(0, 300));
await app.goto("home");
await page.waitForTimeout(2500);
const row = page.getByText("أفلام أعجبتني");
await row.first().scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
await shot("home");
check("and its lists are on the home screen", (await row.count()) > 0 && sent.some((s) => s.includes("/my-own-address/catalog/movie/letterboxd-liked")), sent.join(" | "));
check("nothing else was asked of Stremboxd", sent.every((s) => s.startsWith("GET /my-own-address/")), sent.join(" | "));
const errors = app.errors.filter((e) => e.startsWith("pageerror"));
check("no script errors", errors.length === 0, errors.join(" | "));
await app.close();

console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);
