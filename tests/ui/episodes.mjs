// The names and stories of episodes are in Arabic, whatever TMDB has of them.
//
//   node tests/ui/episodes.mjs
import assert from "node:assert/strict";
import { fakeNetwork } from "./fake-network.mjs";
import { open } from "./harness.mjs";

const NAMES = ["Pilot", "The Long Night", "Episode 3", "Homecoming"];
const ARABIC = { Pilot: "البداية", "The Long Night": "الليلة الطويلة", Homecoming: "العودة", "A stranger arrives.": "يصل رجل غريب." };
const reply = (body) => ({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });

const translated = [];
const net = fakeNetwork();
net.extra = (address) => {
  const url = new URL(address);
  if (url.hostname === "translate.googleapis.com") {
    const q = url.searchParams.get("q");
    translated.push(q);
    return reply([[[q.split("\n").map((line) => ARABIC[line] ?? line).join("\n")]]]);
  }
  const season = url.pathname.match(/\/tv\/\d+\/season\/(\d+)$/);
  if (!season) return null;
  const english = url.searchParams.get("language") === "en";
  // As TMDB does for a series nobody translated: a counted name and no story.
  return reply({ id: 1, episodes: NAMES.map((name, i) => ({ id: 9000 + i, episode_number: i + 1, season_number: Number(season[1]), name: english ? name : `الحلقة ${i + 1}`, overview: english ? "A stranger arrives." : "", still_path: `/b${9000 + i}.png`, air_date: "2024-01-01", runtime: 48, vote_average: 8 })) });
};

for (const layout of ["list", "strip", "grid"]) {
  const app = await open({ width: 1920, height: 1080, route: net.route, settings: { tmdbKey: "k", episodeLayout: layout, showEpisodeDescription: true } });
  try {
    await app.page.waitForFunction(() => window.harbor?.navigate);
    assert.ok(await app.show({ kind: "meta", meta: { id: "tmdb:tv:2001", type: "series", name: "مسلسل رقم 1", poster: "https://image.tmdb.org/t/p/w500/p2001.png" } }));
    await app.page.locator("[data-episodes]").scrollIntoViewIfNeeded();
    await app.page.getByText("العودة", { exact: true }).first().waitFor({ timeout: 8000 });
    const text = await app.page.locator("[data-episodes]").innerText();
    for (const want of ["البداية", "الليلة الطويلة", "الحلقة 3", "العودة"]) assert.ok(text.includes(want), `${layout}: "${want}" is missing in ${text.slice(0, 400)}`);
    if (layout !== "strip") assert.ok(text.includes("يصل رجل غريب."), `${layout}: the story is in Arabic`);
    assert.ok(!NAMES.some((n) => text.includes(n)), `${layout}: English is left in ${text.slice(0, 400)}`);
    assert.deepEqual(app.errors.filter((e) => !e.includes("Failed to load resource")), []);
    if (process.env.SHOTS) await app.page.screenshot({ path: `${process.env.SHOTS}/episodes-${layout}.png` });
    console.log(`${layout}: ok, ${translated.length} translation requests so far`);
  } finally {
    await app.browser.close();
  }
}
process.exit(0);
