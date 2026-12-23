// Rows that scroll sideways, in an interface that reads from the right: a row
// begins at its right end, "next" goes on to the left, and the programme guide
// opens at the present hour.
//
//   pnpm build && node tests/ui/rows.mjs
import { open } from "./harness.mjs";
import { fakeNetwork } from "./fake-network.mjs";
import { tv } from "./fake-tv.mjs";

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail && !ok ? `  (${detail})` : ""}`);
};

const net = fakeNetwork();
net.extra = tv.extra;
const start = (mode, width) => open({ width, height: 900, route: net.route, storage: { ...net.signedIn, "harbor.iptv.viewMode": mode }, settings: { tmdbKey: "test", ...tv.settings } });

const BACK = "[aria-label='السابق']";
const ON = "[aria-label='التالي']";

/** Marks the first rows that are wider than their place and have arrows. */
const findRows = (ON) => {
  let n = 0;
  document.querySelectorAll("[data-row], [data-row-box]").forEach((e) => { delete e.dataset.row; delete e.dataset.rowBox; });
  const wide = [...document.querySelectorAll("#root *")].filter((el) => el.clientWidth >= 200 && el.scrollWidth >= el.clientWidth + 40 && /auto|scroll/.test(getComputedStyle(el).overflowX) && el.checkVisibility());
  for (const el of wide) {
    if (n === 6) break;
    let box = el.parentElement;
    while (box && !box.querySelector(ON)) box = box.parentElement;
    // Arrows of a row further down are not this row's.
    if (!box || wide.some((other) => other !== el && box.contains(other))) continue;
    el.dataset.row = box.dataset.rowBox = String(n++);
  }
  return n;
};

async function rows(app, screen) {
  const n = await app.page.evaluate(findRows, ON);
  check(`${screen}: rows with arrows were found`, n > 0);
  for (let i = 0; i < n; i++) {
    const row = app.page.locator(`[data-row="${i}"]`);
    await row.evaluate((e) => e.scrollIntoView({ block: "center" }));
    const at = async () => { await app.page.waitForTimeout(900); return row.evaluate((e, arrows) => ({ name: e.closest("section")?.querySelector("h2, h3")?.textContent ?? "", at: Math.round(e.scrollLeft), room: e.scrollWidth - e.clientWidth, shown: arrows.map((a) => { const b = e.closest("[data-row-box]").querySelector(a); return !!b && !b.disabled && getComputedStyle(b).pointerEvents !== "none"; }) }), [BACK, ON]); };
    const press = (arrow) => row.evaluate((e, a) => e.closest("[data-row-box]").querySelector(a)?.click(), arrow);
    const first = await at();
    await press(ON);
    const next = await at();
    await press(BACK);
    const back = await at();
    // Some rows fetch more when their end comes near.
    let end;
    for (let i = 0; i < 12 && !(end && end.at <= 4 - end.room); i++) {
      await row.evaluate((e) => { e.scrollLeft = -e.scrollWidth; });
      end = await at();
    }
    const text = JSON.stringify({ first, next, back, end });
    check(`${screen}: row ${i + 1} goes on, comes back, and knows its ends`, Math.abs(first.at) < 5 && !first.shown[0] && first.shown[1] && next.at < -60 && next.shown[0] && Math.abs(back.at) < 5 && end.shown[0] && !end.shown[1], text);
  }
}

{
  const app = await start("guide", 1600);
  await app.page.waitForFunction(() => window.harbor?.navigate);
  await app.show({ kind: "live" });
  await app.page.waitForTimeout(4000);
  const guide = await app.page.evaluate(() => {
    const now = document.querySelector("[data-now-line]");
    let scroller = now?.parentElement;
    while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowX)) scroller = scroller.parentElement;
    if (!now || !scroller) return null;
    const line = now.getBoundingClientRect(), box = scroller.getBoundingClientRect();
    const under = [...scroller.querySelectorAll("[data-program]")].filter((b) => { const r = b.getBoundingClientRect(); return r.left <= line.left && r.right >= line.left && r.height > 20; });
    return { line: line.left, left: box.left, right: box.right, at: scroller.scrollLeft, live: under.filter((b) => (b.getAttribute("aria-label") ?? "").includes("مباشر")).length, under: under.length };
  });
  check("the guide opens at the present hour", !!guide && guide.line > guide.left + 50 && guide.line < guide.right - 150, JSON.stringify(guide));
  check("the line of the present hour crosses the programmes that are on", !!guide && guide.live > 3 && guide.live === guide.under, JSON.stringify(guide));
  check("no errors in the guide", !app.errors.some((e) => e.startsWith("pageerror")), app.errors.join(" "));
  await app.close();
}
{
  const app = await start("home", 1000);
  await app.page.waitForFunction(() => window.harbor?.navigate);
  await app.show({ kind: "live" });
  await app.page.waitForTimeout(4000);
  await rows(app, "live");
  await app.show({ kind: "discover" });
  await app.page.waitForTimeout(3000);
  await rows(app, "discover");
  await app.show({ kind: "service", service: "netflix" });
  await app.page.waitForTimeout(2500);
  await rows(app, "service");
  check("no errors in the rows", !app.errors.some((e) => e.startsWith("pageerror")), app.errors.join(" "));
  await app.close();
}
process.exit(failed ? 1 : 0);
