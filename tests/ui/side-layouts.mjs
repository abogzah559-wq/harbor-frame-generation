// The menus down the side of the window, in every layout that has one: all entries
// are in sight at once, none is cut in half and none lies over another.
//
//   pnpm build && node tests/ui/side-layouts.mjs [theme]   (SHOTS=dir keeps pictures)
import { open, CURRENT } from "./harness.mjs";
import { fakeNetwork } from "./fake-network.mjs";

const only = process.argv[2];
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail && !ok ? `  (${detail})` : ""}`);
};

const SIZES = [[960, 600], [1280, 640], [1280, 800], [1920, 1080]];

/** Runs in the page: what is wrong with the menu's buttons. */
function look() {
  const aside = document.querySelector("aside");
  const list = [...aside.querySelectorAll("*")].find((e) => /auto|scroll/.test(getComputedStyle(e).overflowY));
  const frame = list.getBoundingClientRect();
  const boxes = [...aside.querySelectorAll("button")].filter((b) => b.checkVisibility()).map((b) => ({ name: b.getAttribute("aria-label") ?? b.textContent.trim(), inList: list.contains(b), ...b.getBoundingClientRect().toJSON() }));
  const entries = boxes.filter((b) => b.inList);
  return {
    count: entries.length,
    cut: entries.filter((b) => b.top < frame.top - 1 || b.bottom > frame.bottom + 1),
    low: entries.filter((b) => b.height < 24),
    over: boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.top < b.bottom - 1 && b.top < a.bottom - 1 && a.left < b.right - 1 && b.left < a.right - 1)),
    out: boxes.filter((b) => b.top < 0 || b.bottom > innerHeight),
  };
}

for (const preset of ["velvet", "nord", "dracula", "forest", "stremio", "cool-grey"]) {
  if (only && only !== preset) continue;
  for (const collapsed of preset === "velvet" || preset === "nord" ? [false, true] : [false]) {
    const net = fakeNetwork();
    const app = await open({ width: 960, height: 600, route: net.route, storage: net.signedIn, settings: { ...CURRENT, tmdbKey: "test", theme: { preset }, sidebarCollapsed: collapsed, showPlaylistsTab: true } });
    await app.page.waitForTimeout(3500);
    if (preset === "cool-grey") await app.page.locator("button[aria-expanded=false]").first().click();
    for (const [width, height] of SIZES) {
      await app.page.setViewportSize({ width, height });
      await app.page.waitForTimeout(500);
      const where = `${preset}${collapsed ? " (closed)" : ""} ${width}x${height}`;
      if (process.env.SHOTS) await app.page.screenshot({ path: `${process.env.SHOTS}/${preset}${collapsed ? "-closed" : ""}-${width}x${height}.png`, clip: { x: width - 320, y: 0, width: 320, height } });
      const { count, ...wrong } = await app.page.evaluate(look);
      check(`${where}: ${count} entries in sight, whole and apart`, count > 10 && Object.values(wrong).flat().length === 0, Object.entries(wrong).flatMap(([k, list]) => list.map((b) => `${b.name} ${k} ${b.height.toFixed(1)}`)).join(", "));
    }
    await app.close();
  }
}
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);
