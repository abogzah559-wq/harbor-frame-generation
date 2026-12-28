/**
 * Opens the page of every anime in `titles.mjs` and looks at its large picture:
 * where it comes from, how large it is, and how large it is drawn. One of 1920
 * or more fills the page, one of 1280 or more is drawn at its own size, and
 * where there is none the poster stands in, sharp. None may be enlarged.
 */
import fs from "node:fs";
import path from "node:path";
import { showFrame } from "../ui/show-frame.mjs";
import { TITLES } from "./titles.mjs";
import { shoot } from "./window.mjs";

/** Runs in the page. What the page of a title has at its top, once it stands still. */
function look(id) {
  const top = [...document.querySelectorAll("main")].at(-1)?.querySelector("section .settle-in");
  if (!top || !top.children.length) return null;
  const visible = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const calm = [...top.querySelectorAll("[data-calm]")].at(-1);
  const pictures = [...top.querySelectorAll("img")].filter((i) => i.naturalWidth && i.offsetWidth && visible(i) && getComputedStyle(i).opacity === "1");
  const it = pictures.at(-1);
  const kept = JSON.parse(localStorage.getItem("harbor.anime-art.v1") ?? "[]").find((t) => t.ids.includes(id));
  if (!it || !(kept?.backdrop?.url || kept?.backdrop?.part || kept?.backdrop?.at)) return null;
  const kind = calm?.contains(it) ? calm.dataset.calm : "whole";
  const from = { whole: kept.backdrop.url, part: kept.backdrop.part?.url, poster: kept.poster?.url }[kind];
  const [w, h] = [it.offsetWidth * devicePixelRatio, it.offsetHeight * devicePixelRatio];
  return {
    kind,
    from: from ? new URL(from).hostname : "",
    natural: `${it.naturalWidth}x${it.naturalHeight}`,
    drawn: `${Math.round(w)}x${Math.round(h)}`,
    // 1920 and more may fill a larger screen.
    enlarged: it.naturalWidth < 1910 ? Number(Math.max(w / it.naturalWidth, h / it.naturalHeight).toFixed(2)) : 1,
    // A backdrop that is known and still on its way takes the poster's place in a moment.
    settled: top.children.length === 1 && (kind === "whole" || !kept.backdrop.url),
  };
}

export async function pages(page, out, check) {
  fs.mkdirSync(out, { recursive: true });
  const table = [];
  for (const [mal, group, type, name] of TITLES) {
    const id = `mal:${mal}`;
    await page.evaluate(showFrame, { kind: "meta", meta: { id, type, name } });
    const start = Date.now();
    let first = 0;
    let seen = null;
    while (Date.now() - start < 20_000 && !(seen?.settled && Date.now() - start > 1500)) {
      await page.waitForTimeout(150);
      seen = await page.evaluate(look, id).catch(() => null);
      if (seen && !first) first = Date.now() - start;
    }
    await page.waitForTimeout(700);
    const file = `${group}-${mal}.jpg`;
    await shoot(page, path.join(out, file));
    table.push({ mal, group, name, file, ms: first, ...(seen ?? { kind: "none" }) });
    console.log(`     ${group} ${name}: ${seen ? `${seen.kind} ${seen.from} ${seen.natural} as ${seen.drawn}, ${first} ms` : "nothing"}`);
    await page.evaluate(showFrame, { kind: "home" });
    await page.waitForTimeout(300);
  }
  fs.writeFileSync(path.join(out, "table.json"), JSON.stringify(table, null, 1));
  const of = (kind) => table.filter((t) => t.kind === kind).length;
  check(`the pages of ${table.length} anime have their picture`, of("none") === 0, `whole ${of("whole")}, at its own size ${of("part")}, poster ${of("poster")}`);
  const large = table.filter((t) => t.enlarged > 1.02);
  check("none is drawn larger than it is", large.length === 0, large.map((t) => `${t.name} x${t.enlarged}`).join(", "));
}
