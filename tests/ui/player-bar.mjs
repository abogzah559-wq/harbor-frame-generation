// The player's bottom bar with a layout of the viewer's own: however many buttons
// stand on one side, none lies over another, none leaves the window and each is
// wide enough to be hit. The bar as it ships stays in one line.
//
//   pnpm build && node tests/ui/player-bar.mjs [layout]   (SHOTS=dir keeps pictures)
import { episode, player } from "./player.mjs";

const only = process.argv[2] ?? "";
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail && !ok ? `  (${detail})` : ""}`);
};

const MENUS = "pick-another audio-menu subtitle-menu aspect-menu anime4k-menu hdr-toggle frame-gen speed-menu screenshot song-id pip cast fullscreen".split(" ");
const PLAY = "prev-episode seek-back play-pause seek-forward next-episode".split(" ");
const LAYOUTS = {
  "as it ships": null,
  "14 on the right": { left: ["volume"], center: PLAY.slice(0, 4), right: [...MENUS, "next-episode"] },
  "14 on the left": { left: [...MENUS, "next-episode"], center: PLAY.slice(0, 4), right: ["volume"] },
  "14 in the middle": { left: ["volume"], center: [...MENUS, "play-pause"], right: ["seek-back", "seek-forward"] },
  "all on the right": { left: [], center: [], right: ["volume", ...PLAY, ...MENUS] },
};
const SIZES = [[960, 600], [1280, 800], [1920, 1080]];

const { play, close } = await player();
for (const theme of ["default", "stremio"]) {
  for (const [name, sides] of Object.entries(LAYOUTS)) {
    if (!`${theme} ${name}`.includes(only)) continue;
    const slots = Object.entries(sides ?? {}).flatMap(([side, ids]) => ids.map((id, order) => ({ id, slot: `bottom-${side}`, order })));
    const controls = [{ id: "back", slot: "top-right", order: 0 }, { id: "time-start", slot: "seek-leading", order: 0 }, { id: "time-end", slot: "seek-trailing", order: 0 }, ...slots];
    const layouts = { profiles: [{ id: "a", name, themeId: theme, config: { rev: 3, controls }, createdAt: 1, modifiedAt: 1 }], active: { [theme]: "a" } };
    const app = await play(
      { playerChromeTheme: theme, songIdEnabled: true, playerAnime4kFolder: "C:\\shaders" },
      { src: { ...episode, url: "https://video.example.com/show.mkv" }, storage: sides ? { "harbor.player.chrome.profiles.v1": JSON.stringify(layouts) } : {} },
    );
    for (const [width, height] of SIZES) {
      await app.page.setViewportSize({ width, height });
      await app.page.waitForTimeout(500);
      await app.page.mouse.move(width / 2 + (width % 7), height / 2);
      await app.page.waitForTimeout(500);
      const bar = await app.page.evaluate(() => {
        const boxes = [...document.querySelectorAll("[dir=ltr] button")]
          .filter((b) => b.checkVisibility({ opacityProperty: true }) && b.getBoundingClientRect().width > 0 && b.getBoundingClientRect().top > innerHeight - 260)
          .map((b) => ({ name: b.getAttribute("aria-label") ?? b.textContent, ...b.getBoundingClientRect().toJSON() }));
        const over = boxes.flatMap((a, i) =>
          boxes.slice(i + 1).filter((b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1).map((b) => `${a.name} × ${b.name}`),
        );
        return {
          over,
          out: boxes.filter((b) => b.left < 0 || b.right > innerWidth || b.bottom > innerHeight).map((b) => b.name),
          narrow: boxes.filter((b) => b.width < 30).map((b) => `${b.name} ${b.width.toFixed(1)}`),
          lines: new Set(boxes.filter((b) => !/^\d/.test(b.name)).map((b) => Math.round((b.top + b.bottom) / 20))).size,
          all: boxes.length,
        };
      });
      if (process.env.SHOTS) await app.page.screenshot({ path: `${process.env.SHOTS}/${theme}-${name.replaceAll(" ", "-")}-${width}.png` });
      const where = `${theme}, ${name}, ${width}`;
      check(`${where}: ${bar.all} buttons, none over another`, bar.all > 0 && bar.over.length === 0, bar.over.join(", "));
      check(`${where}: all in the window`, bar.out.length === 0, bar.out.join(", "));
      check(`${where}: all can be hit`, bar.narrow.length === 0, bar.narrow.join(", "));
      if (!sides) check(`${where}: one line`, bar.lines === 1, `${bar.lines} lines`);
    }
    await app.close();
  }
}
await close();
console.log(failed ? `${failed} failed` : "all fine");
process.exit(failed ? 1 : 0);
