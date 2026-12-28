/**
 * Rolls the front page from its top to its end and back with the mouse wheel,
 * as somebody does who looks for something: a few notches, a short look, more
 * notches. Tells how long each frame took and how busy the page was. Measured
 * from outside, so that releases can be compared.
 */
import fs from "node:fs";

/** Runs in the page: writes down when each frame came and where the page was. */
function record() {
  const main = [...document.querySelectorAll("main")].at(-1);
  const it = (window.__scroll = { frames: [], tasks: [], on: true });
  it.watch = new PerformanceObserver((list) => it.tasks.push(...list.getEntries().map((e) => Math.round(e.duration))));
  it.watch.observe({ type: "longtask" });
  const tick = (now) => {
    it.frames.push([now, main.scrollTop]);
    if (it.on) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function stop() {
  const it = window.__scroll;
  it.on = false;
  it.watch.disconnect();
  return { frames: it.frames, tasks: it.tasks };
}

const sorted = (all) => [...all].sort((a, b) => a - b);
const at = (all, part) => all[Math.min(all.length - 1, Math.floor(all.length * part))] ?? 0;

/** What the frames say that came while the page was moving. `budget`: one frame of the screen. */
export function measure({ frames, tasks }, budget) {
  const gaps = [];
  let still = 0;
  let back = 0;
  for (let i = 1; i < frames.length; i++) {
    const moved = frames[i][1] - frames[i - 1][1];
    const moves = moved !== 0 || (frames[i + 1] && frames[i + 1][1] !== frames[i][1]);
    if (!moves) continue;
    gaps.push(frames[i][0] - frames[i - 1][0]);
    if (moved === 0) still++;
    if (i > 1 && Math.sign(moved) * Math.sign(frames[i - 1][1] - frames[i - 2][1]) < 0) back++;
  }
  const all = sorted(gaps);
  const late = gaps.filter((g) => g > budget * 1.5).length;
  const round = (n) => Number(n.toFixed(1));
  return {
    /** where the page was at last */
    left: Math.round(frames.at(-1)?.[1] ?? -1),
    frames: gaps.length, budget: round(budget), median: round(at(all, 0.5)), p95: round(at(all, 0.95)), p99: round(at(all, 0.99)), max: round(all.at(-1) ?? 0),
    late, latePercent: round((late / Math.max(gaps.length, 1)) * 100), still, back,
    longTasks: tasks.length, longest: Math.max(0, ...tasks), px: Math.round(Math.max(...frames.map((f) => f[1]))),
  };
}

/** What a trace that Chromium wrote says: the main thread's tasks and, of those, what each
 *  frame cost it, in ms of processor time. A screen of 240 Hz gives a frame 4.2 ms. */
export function busy(file) {
  const events = JSON.parse(fs.readFileSync(file, "utf8")).traceEvents;
  const mains = events.filter((e) => e.name === "thread_name" && e.args?.name === "CrRendererMain");
  const byThread = mains.map((m) => events.filter((e) => e.name === "RunTask" && e.tid === m.tid && e.pid === m.pid && e.dur));
  // What draws the pieces of the page, beside the main thread: on a machine without a graphics
  // card this is what makes frames late.
  const drawn = events.filter((e) => e.name === "RasterTask" && e.dur).reduce((ms, e) => ms + e.dur / 1000, 0);
  const run = (byThread.sort((a, b) => b.length - a.length)[0] ?? []).sort((a, b) => a.ts - b.ts);
  const cost = (e) => Math.min(e.tdur ?? e.dur, e.dur) / 1000;
  const ms = sorted(run.map(cost));
  const inFrames = [];
  let i = 0;
  for (const f of events.filter((e) => /BeginMainFrame$/.test(e.name) && e.ph === "X" && e.tid === run[0]?.tid && e.pid === run[0]?.pid).sort((a, b) => a.ts - b.ts)) {
    while (run[i + 1]?.ts <= f.ts) i++;
    inFrames.push(cost(run[i]));
  }
  const each = sorted(inFrames);
  const round = (n) => Number(n.toFixed(2));
  return { drawn: Math.round(drawn), tasks: ms.length, over4: ms.filter((n) => n > 4).length, over8: ms.filter((n) => n > 8).length, over16: ms.filter((n) => n > 16).length, over50: ms.filter((n) => n > 50).length, longest: Number((ms.at(-1) ?? 0).toFixed(1)), total: Math.round(ms.reduce((a, b) => a + b, 0)), frame: { count: each.length, median: round(at(each, 0.5)), p95: round(at(each, 0.95)), p99: round(at(each, 0.99)), max: round(each.at(-1) ?? 0) } };
}

/** `browser` and `trace`: also what the page was busy with, written to that file. */
export async function scrollHome(page, { browser, trace, most = 40, rest = 5000 } = {}) {
  await page.waitForTimeout(rest);
  const size = await page.evaluate(() => [innerWidth, innerHeight]);
  await page.mouse.move(size[0] / 2, size[1] * 0.6);
  const budget = await page.evaluate(async () => {
    const gaps = [];
    let last = 0;
    for (let i = 0; i < 90; i++) {
      const now = await new Promise(requestAnimationFrame);
      if (last) gaps.push(now - last);
      last = now;
    }
    return gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
  });
  const roll = async (dy) => {
    await page.evaluate(record);
    for (let turn = 0; turn < most; turn++) {
      const before = await page.evaluate(() => [...document.querySelectorAll("main")].at(-1).scrollTop);
      for (let i = 0; i < 6; i++) {
        await page.mouse.wheel(0, dy);
        await page.waitForTimeout(45);
      }
      await page.waitForTimeout(turn % 3 === 2 ? 900 : 250);
      if (before === (await page.evaluate(() => [...document.querySelectorAll("main")].at(-1).scrollTop))) break;
    }
    return page.evaluate(stop);
  };
  if (trace) await browser.startTracing(page, { path: trace, categories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "toplevel", "blink.user_timing", "v8.execute", "cc"] });
  const down = await roll(120);
  const short = await page.evaluate(() => {
    const main = [...document.querySelectorAll("main")].at(-1);
    return Math.round(main.scrollHeight - main.clientHeight - main.scrollTop);
  });
  const up = await roll(-120);
  if (trace) await browser.stopTracing();
  return { hz: Math.round(1000 / budget), down: { ...measure(down, budget), short }, up: measure(up, budget), ...(trace ? { busy: busy(trace) } : {}) };
}
