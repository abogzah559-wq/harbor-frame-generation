// What the user had is still there after a bad day: the home screen when nothing
// answers, the settings when the browser's storage was emptied, and Arabic menus
// under the themes that bring their own.
//
//   pnpm build && node tests/ui/kept.mjs
import { open, CURRENT } from "./harness.mjs";
import { fakeNetwork } from "./fake-network.mjs";
import { leftInEnglish } from "./english.mjs";

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail && !ok ? `  (${detail})` : ""}`);
};
const answer = (v) => ({ status: 200, contentType: "application/json", body: JSON.stringify(v) });

{
  const catalogs = [["top", "Addon Picks"], ["ar1", "أفلام عربية"], ["ar2", "أفلام خليجية"]].map(([id, name]) => ({ type: "movie", id, name }));
  const manifest = { id: "my.addon", name: "My Addon", version: "1.0.0", resources: ["catalog"], types: ["movie"], catalogs };
  const net = fakeNetwork();
  net.extra = (u) => {
    if (u === "https://addon.test/manifest.json") return answer(manifest);
    const id = u.match(/^https:\/\/addon\.test\/catalog\/movie\/(\w+)\.json/)?.[1];
    return id ? answer({ metas: Array.from({ length: 12 }, (_, i) => ({ id: `tt99${catalogs.findIndex((c) => c.id === id)}${i}00`, type: "movie", name: `${id} ${i}`, poster: `https://pics.test/poster/${300 + i}.png` })) }) : null;
  };
  const storage = {
    ...net.signedIn,
    "harbor.addons.seeded.v1": "1",
    "harbor.installed-addons": JSON.stringify([{ id: "my.addon", transportUrl: "https://addon.test/manifest.json", manifest, installedAt: 1 }]),
  };
  const app = await open({ width: 1920, height: 2300, route: net.route, settings: { tmdbKey: "test" }, storage });
  const restart = async (ms) => {
    await app.page.reload({ waitUntil: "commit" });
    await app.page.waitForTimeout(ms);
    return app.page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("harbor.home.rows.v1") && !k.endsWith(":anime"));
      const { rows = [], hero = [] } = JSON.parse(localStorage.getItem(key) ?? "{}");
      return { rows: rows.map((r) => r.key).sort().join(" "), hero: hero.length };
    });
  };
  const before = await restart(12_000);
  check("an addon's Arabic rows are all there", ["top", "ar1", "ar2"].every((id) => before.rows.includes(`my.addon-movie-${id}`)), before.rows);
  net.fail = () => true;
  for (const time of ["first", "second"]) {
    const now = await restart(12_000);
    check(`${time} start without a connection keeps every saved row and the banner`, now.rows === before.rows && now.hero === before.hero && now.hero > 0, `${JSON.stringify(before)} → ${JSON.stringify(now)}`);
  }
  await app.close();
}

{
  const net = fakeNetwork();
  const chosen = { region: "SA", posterScale: 1.25, hidePosterTitles: true };
  const app = await open({ width: 1600, height: 900, route: net.route, storage: net.signedIn, invoke: { settings_read: JSON.stringify({ ...CURRENT, ...chosen, tmdbKey: "test" }) } });
  await app.page.waitForTimeout(4000);
  const same = (json) => Object.entries(chosen).every(([k, v]) => JSON.parse(json ?? "{}")[k] === v);
  check("settings come back from their file", same(await app.page.evaluate(() => localStorage.getItem("harbor.settings"))));
  const writes = await app.calls("settings_write");
  check("and the file keeps them", writes.length > 0 && writes.every((w) => same(w.args.content)), `${writes.length} writes`);

  for (const [layout, key] of [["Arabic", "ن"], ["Latin", "k"]]) {
    const fields = () => app.page.evaluate(() => [...document.querySelectorAll("input")].filter((i) => i.getBoundingClientRect().width > 0).length);
    const closed = await fields();
    await app.page.evaluate((k) => window.dispatchEvent(new KeyboardEvent("keydown", { key: k, code: "KeyK", ctrlKey: true, bubbles: true, cancelable: true })), key);
    await app.page.waitForTimeout(900);
    check(`Ctrl+K opens search on the ${layout} layout`, (await fields()) > closed);
    await app.page.keyboard.press("Escape");
    await app.page.waitForTimeout(600);
  }
  await app.close();
}

for (const preset of ["feishin", "elegantfin"]) {
  const net = fakeNetwork();
  const app = await open({ width: 1600, height: 900, route: net.route, storage: net.signedIn, settings: { ...CURRENT, tmdbKey: "test", theme: { preset } } });
  await app.page.waitForTimeout(5000);
  const english = await leftInEnglish(app.page);
  check(`the theme ${preset} is Arabic`, english.length === 0, english.join(", "));
  await app.close();
}

console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);
