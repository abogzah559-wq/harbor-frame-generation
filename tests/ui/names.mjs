// Names given by others stay as they are, even when they equal a word of the
// interface: a film called "Home" is not the menu item.
//
//   node tests/ui/names.mjs
import assert from "node:assert/strict";
import { fakeNetwork } from "./fake-network.mjs";
import { open } from "./harness.mjs";

const film = (n, name) => ({ id: `tt000900${n}`, type: "movie", name, releaseInfo: "2024", poster: `https://pics.test/poster/${n}.png`, description: "Watch" });
const NAMES = ["Home", "Velvet", "Noir"];

const net = fakeNetwork();
const app = await open({ width: 1920, height: 1080, route: net.route, settings: { tmdbKey: "k" } });
const { page } = app;
try {
  await page.waitForFunction(() => window.harbor?.navigate);
  for (const [i, name] of NAMES.entries()) {
    assert.ok(await app.show({ kind: "meta", meta: film(i, name) }));
    await page.getByRole("heading", { level: 1 }).filter({ visible: true }).first().waitFor();
    await page.waitForTimeout(800);
    const titles = await page.$$eval("h1", (all) => all.filter((h) => h.checkVisibility()).map((h) => h.textContent));
    assert.ok(titles.includes(name), `the page of "${name}" shows ${JSON.stringify(titles)}`);
  }
  console.log(`names: ${NAMES.join(", ")} stay as they are`);
} finally {
  await app.browser.close();
}
process.exit(0);
