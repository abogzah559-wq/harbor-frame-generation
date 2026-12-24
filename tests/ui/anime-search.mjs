// An anime is found by the name it has in Harbor, and the search fields of the
// library look at that name too, not only at the one it came with.
//
//   pnpm build && node tests/ui/anime-search.mjs [--shots=<dir>]
import { strict as assert } from "node:assert";
import { ARABIC } from "./english.mjs";
import { fakeNetwork } from "./fake-network.mjs";
import { open } from "./harness.mjs";

const shots = process.argv.find((a) => a.startsWith("--shots="))?.slice(8);
const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
const at = new Date(Date.now() - 3_600_000).toISOString();
const saved = [["tt0434706", "Monster"], ["tt0000001", "Another title"]].map(([_id, name], i) => ({
  _id, name, type: "series", poster: `https://pics.test/poster/${i}.png`, removed: false, temp: false, _ctime: at, _mtime: at,
  state: { timeOffset: 1_800_000, duration: 6_000_000, flaggedWatched: 0, video_id: `${_id}:1:1`, lastWatched: at },
}));
const net = fakeNetwork();
net.extra = (address, req) => {
  const { hostname, pathname } = new URL(address);
  const body = req.body ?? "";
  if (hostname === "graphql.anilist.co" && body.includes("id_in") && body.includes("averageScore"))
    return json({ data: { Page: { media: JSON.parse(body).variables.ids.map((id) => ({
      id, idMal: id, format: "TV", seasonYear: 2004, averageScore: 88, title: { english: `Title ${id}`, romaji: `Taitoru ${id}` }, coverImage: { extraLarge: `https://pics.test/poster/${id}.png` },
    })) } } });
  if (hostname === "api.jikan.moe" && address.includes("/anime?q=")) return json({ data: [] });
  if (hostname !== "api.strem.io") return null;
  if (pathname.endsWith("datastoreMeta")) return json({ result: saved.map((i) => [i._id, i._mtime]) });
  return pathname.endsWith("datastoreGet") ? json({ result: saved }) : null;
};

const app = await open({ width: 1440, height: 900, route: net.route, settings: { tmdbKey: "test" }, storage: net.signedIn });
const { page } = app;
await page.waitForFunction(() => window.harbor?.search);
await page.evaluate(() => window.harbor.search());
const input = page.locator("input:focus");
await input.fill("مونستر");
// The anime called so is the best result, from the first one shown.
const best = page.locator("section", { has: page.getByText(ARABIC["Top match"], { exact: true }) }).last().locator("h2");
await best.waitFor({ timeout: 8000 });
assert.equal(await best.textContent(), "مونستر");
const section = page.locator("section", { has: page.getByRole("heading", { name: ARABIC.Anime, exact: true }) }).last();
await section.getByRole("button", { name: /^مونستر\s*2004/ }).first().waitFor({ timeout: 8000 });
if (shots) await page.screenshot({ path: `${shots}/anime-search.png` });
await page.keyboard.press("Escape");

await app.goto("library");
await page.getByRole("button", { name: ARABIC["library.history"], exact: true }).first().click();
const field = page.getByPlaceholder(ARABIC["Search title…"]).first();
for (const [typed, want] of [["مونستر", 1], ["monster", 1], ["لا أحد", 0], ["", 2]]) {
  await field.fill(typed);
  await page.waitForTimeout(300);
  assert.equal(await page.getByRole("button", { name: ARABIC["Remove from watchlist"], exact: true }).count(), want, `"${typed}" finds ${want}`);
}
if (shots) await page.screenshot({ path: `${shots}/library-search.png` });
console.log("anime-search: ok");
await app.close();
process.exit(0);
