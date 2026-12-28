/** The same scroll of the front page with one style changed at a time. */
import fs from "node:fs";
import path from "node:path";
import { closePort, launch, openPort, program } from "./app.mjs";
import { scrollHome } from "./scroll.mjs";
const [dir, out, only] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const ALL = ".harbor-lift,.harbor-rank-poster,.harbor-tile-body";
const VARIANTS = {
  "warm up": "",
  base: "",
  "layers as before": `${ALL}{will-change:transform !important}`,
  "all rows drawn": ".harbor-far{content-visibility:visible !important}",
  "both": `${ALL}{will-change:transform !important} .harbor-far{content-visibility:visible !important}`,
  "never a layer": `${ALL}{will-change:auto !important}`,
  "no text shadow": "*{text-shadow:none !important}",
  "no shield": 'body > div[style*="2147483647"]{display:none !important}',
  "base again": "",
};
function threads(file) {
  const ev = JSON.parse(fs.readFileSync(file, "utf8")).traceEvents;
  const names = new Map();
  for (const e of ev) if (e.ph === "M" && e.name === "thread_name") names.set(`${e.pid}.${e.tid}`, e.args.name);
  const sum = new Map();
  for (const e of ev) {
    if (!e.dur || e.ph !== "X" || !/RunTask|RasterTask|ImageDecodeTask|ThreadPool_RunTask|DecodeImage|Decode Image|SwapBuffers|DoEndRasterCHROMIUM|RasterCHROMIUM/.test(e.name) || /ThreadController|TaskGraph/.test(e.name)) continue;
    const k = `${(names.get(`${e.pid}.${e.tid}`) ?? "?").replace(/\d+$/, "")} ${e.name}`;
    const s = sum.get(k) ?? [0, 0, 0];
    s[0]++; s[1] += e.dur / 1000; s[2] = Math.max(s[2], e.dur / 1000);
    sum.set(k, s);
  }
  return [...sum].sort((a, b) => b[1][1] - a[1][1]).slice(0, 9).map(([k, [n, ms, max]]) => `${k} ${ms.toFixed(0)} ms/${n}x/max ${max.toFixed(0)}`).join(" | ");
}
openPort();
const app = await launch(program(path.resolve(dir)));
const { page } = app;
await page.evaluate(() => {
  localStorage.setItem("harbor.onboarding", JSON.stringify({ onboarded: true, nudges: {} }));
  return innerWidth < screen.availWidth - 20 && window.__TAURI_INTERNALS__.invoke("plugin:window|toggle_maximize", { label: "main" });
});
const gpu = await page.evaluate(() => { const g = document.createElement("canvas").getContext("webgl"); const x = g?.getExtension("WEBGL_debug_renderer_info"); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : "no webgl"; });
console.log(`     ${gpu}`);
for (const [name, css] of Object.entries(VARIANTS)) {
  if (only && !only.split(",").includes(name)) continue;
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector('main [data-scroll-anchor^="row:"]', { timeout: 60_000 });
  if (css) await page.addStyleTag({ content: css });
  const trace = path.join(out, "x.json");
  const r = await scrollHome(page, { browser: page.context().browser(), trace });
  const l = (d) => `median ${d.median} p95 ${d.p95} p99 ${d.p99} max ${d.max} late ${d.latePercent}% long ${d.longTasks}`;
  console.log(`     ${name}: down ${l(r.down)}; up ${l(r.up)}; page frame ${r.busy.frame.median}/${r.busy.frame.p95}`);
  console.log(`         ${threads(trace)}`);
  fs.rmSync(trace);
}
await app.close();
closePort();
process.exit(0);
