// Opens every settings section at every window size and interface size the app
// supports and fails on clipped text, overlapping controls, text or targets
// below the limits, native drop-downs and sideways overflow.
//
//   pnpm build && node tests/ui/settings-layout.mjs
//
// Options: --size=960x600@1.3 (one combination), --section=<text or number>,
// --shots=<dir> (a full-length picture of every section), --all (print every
// finding instead of the first ones of each kind), --jobs=<n>.
//
// Left out of the checks on purpose: miniature pictures of the interface
// (aria-hidden or data-preview), and links that run inside a sentence, which
// are as tall as their line.
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { leftInEnglish } from "./english.mjs";
import { open, serve } from "./harness.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");

const arg = (name) => {
  const hit = process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  return hit && (hit.split("=")[1] ?? true);
};

const WINDOWS = [[960, 600], [1280, 800], [1920, 1080], [2560, 1440]];
const ZOOMS = [0.9, 1, 1.15, 1.3];
const LIMITS = {
  text: 13, // any text: chips, key caps, counters
  description: 14, // sentences
  label: 15, // row titles, sub-headings, side navigation
  field: 16, // text inside inputs and drop-downs
  fieldHeight: 44,
  target: 40, // anything clickable, both ways
};

// A person who has filled everything in sees more controls than a new one.
const now = Math.floor(Date.now() / 1000);
const FILLED = {
  settings: {
    tmdbKey: "0123456789abcdef0123456789abcdef", omdbKey: "12345678", rpdbKey: "t0-key", fanartKey: "abcdef", tvdbKey: "abcdef",
    rdKey: "rd-key", tbKey: "tb-key", adKey: "ad-key", pmKey: "pm-key", dlKey: "dl-key",
    mdblistKey: "m", geminiKey: "g", auddKey: "a", aiSearchKey: "s", jinaKey: "j",
    songIdEnabled: true, episodeArcGroups: true, hoverPreviewEnabled: true, hideSpoilers: true, playerAnime4k: true, playerSvp: true, svpVpyPath: "C:\\Users\\Admin\\AppData\\Roaming\\SVP4\\harbor.vpy",
    playerHdrToSdr: false, mpvQuality: "quality", mpvHwdec: "on", seekBarStyle: "image", seekDotShape: "image", closeToTray: true, serveWebUi: true,
    discordRichPresence: true, subStyle: "box", simklHomeRailsEnabled: true, remoteStreamServerUrl: "http://192.168.1.20:11470",
    mpvTweaks: { deband: "yes" }, audioDevice: "wasapi/{speakers}",
    preferredLanguages: ["Arabic", "English"], togetherRelayUrl: "https://harbor-relay.example.workers.dev", togetherCfDeployed: true,
    customStreamFilters: [{ id: "f1", name: "دقة عالية بدون كام", includeAny: ["2160p"], exclude: ["cam", "ts"], regex: "" }],
    webhooks: { discordUrl: "https://discord.com/api/webhooks/1/abcdef", telegramUrl: "https://api.telegram.org/bot1/sendMessage?chat_id=1", notifyMovies: true, notifyTv: true, notifyAnime: true, sources: { library: true, all: false, trakt: true, anticipated: false, custom: true } },
    webhookRules: [{ id: "r1", name: "أفلام جديدة", enabled: true, trigger: { event: "newMovie" }, channels: { discord: true, telegram: false } }],
  },
  storage: {
    "harbor.trakt.session.v1": JSON.stringify({ accessToken: "x", refreshToken: "x", createdAt: now, expiresIn: 7_776_000, username: "harbor-viewer" }),
    "harbor.anilist.session.v1": JSON.stringify({ accessToken: "x", createdAt: now, expiresAt: now + 7_776_000, userId: 1, userName: "harbor-viewer" }),
    "harbor.mal.session.v1": JSON.stringify({ accessToken: "x", refreshToken: "x", createdAt: now, expiresAt: now + 7_776_000, expiresIn: 7_776_000, userId: 1, userName: "harbor-viewer" }),
    "harbor.simkl.session.v1": JSON.stringify({ accessToken: "x", createdAt: now, userId: 1, userName: "harbor-viewer", accountType: "free" }),
  },
};

// The same answers on every machine: pictures are drawn, everything else is absent.
const PICTURE = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#567"/></svg>`;
const route = async ({ resource }) =>
  resource === "image" ? { status: 200, contentType: "image/svg+xml", body: PICTURE } : { status: 404, contentType: "application/json", body: "{}" };

/** Runs in the page: measures what is on screen now. */
function measure(LIMITS) {
  const root = document.querySelector("nav.bg-surface").parentElement;
  const main = root.querySelector("main");
  const nav = root.querySelector("nav");
  const found = [];
  const px = (n) => Math.round(n * 10) / 10;
  const say = (kind, el, text, detail) => found.push({ kind, where: path(el), text: (text ?? el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 60), detail });
  const path = (el) => {
    const section = el.closest?.("section[id]")?.id;
    const tag = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}`;
    return `${section ? `${section} ` : nav.contains(el) ? "nav " : ""}${tag}.${String(el.className?.baseVal ?? el.className).split(/\s+/).slice(0, 7).join(".")}`;
  };
  const styles = new Map();
  const css = (el) => styles.get(el) ?? styles.set(el, getComputedStyle(el)).get(el);
  const shown = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true });
  const drawing = (el) => !!el.closest("[aria-hidden=true], [data-preview]");
  const clips = (v) => v === "hidden" || v === "clip";
  const scrolls = (v) => v === "auto" || v === "scroll";
  /** What is left of a rectangle after the boxes that cut it; null when nothing is. */
  const cut = (el, r, stopAt) => {
    let box = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    for (let p = el; p && p !== stopAt && p !== document.body; p = p.parentElement) {
      const s = css(p);
      if (s.position === "fixed") break;
      if (p === main || p === nav) break;
      if (s.overflowX === "visible" && s.overflowY === "visible") continue;
      const b = p.getBoundingClientRect();
      if (s.overflowX !== "visible") box = { ...box, left: Math.max(box.left, b.left), right: Math.min(box.right, b.right) };
      if (s.overflowY !== "visible") box = { ...box, top: Math.max(box.top, b.top), bottom: Math.min(box.bottom, b.bottom) };
    }
    return box.right - box.left > 0.5 && box.bottom - box.top > 0.5 ? box : null;
  };
  /** Things in the same scroller can really cover one another; "still" is everything that never scrolls. */
  const layer = (el) => {
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      const s = css(p);
      if (s.position === "fixed") return "still";
      if (p !== el && scrolls(s.overflowY) && p.scrollHeight > p.clientHeight + 1) return p;
      if (p === main) return main;
    }
    return "still";
  };
  const meets = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1.5;

  // --- text -------------------------------------------------------------
  const texts = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    const text = n.nodeValue.trim();
    if (!text || el.closest("svg, script, style, option, textarea") || !shown(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
    if (!rects.length) continue;
    const r = range.getBoundingClientRect();
    if (el.closest(".sr-only") || r.width < 2) continue;
    texts.push({ el, text, r, rects, drawing: drawing(el) });
  }
  const seen = new Set();
  for (const { el, text, r, drawing: drawn } of texts) {
    if (drawn) continue;
    const s = css(el);
    const size = parseFloat(s.fontSize);
    const inNav = nav.contains(el);
    const sentence = text.length > 30;
    const heading = el.closest("h2,h3,h4,h5,legend,label");
    const next = el.nextElementSibling;
    const rowTitle =
      +s.fontWeight >= 500 && !sentence && next && shown(next) && !next.querySelector("button,input,svg") && next.textContent.trim().length > 30 && +css(next).fontWeight < 500;
    const need = sentence ? LIMITS.description : inNav && el.closest("button") && !el.closest("[data-chip]") && text.length > 5 ? LIMITS.label : heading || rowTitle ? LIMITS.label : LIMITS.text;
    if (size < need - 0.01) say("small-text", el, text, `${px(size)}px, needs ${need}px`);
    // cut by its own box or by one around it
    if (!seen.has(el)) {
      seen.add(el);
      const whole = el.closest("[title]")?.title?.trim();
      if (!(whole && whole.includes(el.textContent.trim()))) {
        for (let p = el; p && p !== main && p !== nav && p !== root; p = p.parentElement) {
          const ps = css(p);
          if (clips(ps.overflowX) && r.width > 0) {
            const b = p.getBoundingClientRect();
            const over = p === el ? p.scrollWidth - p.clientWidth : Math.max(b.left - r.left, r.right - b.right);
            if (over > 1) { say("clipped", el, text, `${px(over)}px of the width is cut`); break; }
          }
          if (clips(ps.overflowY)) {
            const b = p.getBoundingClientRect();
            const over = Math.max(b.top - r.top, r.bottom - b.bottom);
            // a line box is taller than its letters: only a real cut counts
            if (over > size * 0.22) { say("clipped", el, text, `${px(over)}px of the height is cut`); break; }
          }
          if (scrolls(ps.overflowX) || scrolls(ps.overflowY) || ps.position === "fixed") break;
        }
      }
    }
    // spills out of the button or card it sits in
    let box = el;
    for (; box && box !== main && box !== nav; box = box.parentElement) {
      const b = css(box);
      if (scrolls(b.overflowX) || (scrolls(b.overflowY) && box !== el)) { box = null; break; }
      if (parseFloat(b.borderTopWidth) > 0 || !/rgba?\(0, 0, 0, 0\)|transparent/.test(b.backgroundColor)) break;
      if (b.position === "absolute") { box = null; break; }
    }
    if (box && box !== main && box !== nav && css(box).display !== "inline") {
      const b = box.getBoundingClientRect();
      const over = Math.max(b.left - r.left, r.right - b.right, b.top - r.top - size * 0.3, r.bottom - b.bottom - size * 0.3);
      if (over > 1 && !clips(css(box).overflowX)) say("spills", el, text, `${px(over)}px outside its box`);
    }
  }
  // two texts on top of one another
  const flat = texts.filter((x) => !x.drawing).flatMap(({ el, text, rects }) => rects.map((r) => ({ el, text, r: cut(el, r), layer: null }))).filter((x) => x.r);
  for (const x of flat) x.layer = layer(x.el);
  flat.sort((a, b) => a.r.top - b.r.top);
  for (let i = 0; i < flat.length; i++) {
    for (let j = i + 1; j < flat.length && flat[j].r.top < flat[i].r.bottom; j++) {
      const a = flat[i], b = flat[j];
      if (a.el === b.el || a.layer !== b.layer || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 2 && h > Math.min(a.r.bottom - a.r.top, b.r.bottom - b.r.top) * 0.4) say("text-on-text", a.el, `${a.text.slice(0, 25)} × ${b.text.slice(0, 25)}`, `${px(w)}×${px(h)}px`);
    }
  }

  // --- controls ---------------------------------------------------------
  const CONTROL = "button, a[href], input, textarea, select, summary, [role=button], [role=switch], [role=slider], [role=tab], [role=option], [role=combobox], [role=checkbox], [role=radio], [tabindex='0']";
  const controls = [];
  for (const el of root.querySelectorAll(CONTROL)) {
    if (el.tagName === "SELECT") say("native-select", el, el.selectedOptions[0]?.text, "use the shared drop-down");
    if (!shown(el) || drawing(el) || (el.tagName === "INPUT" && (el.type === "hidden" || el.type === "file"))) continue;
    const full = el.getBoundingClientRect();
    if (full.width < 2 || full.height < 2) continue;
    const r = cut(el, full);
    if (!r) continue;
    controls.push({ el, r, full, layer: layer(el) });
    const isField = el.matches("textarea, input:not([type=range], [type=checkbox], [type=radio], [type=color], [type=button])") || el.getAttribute("role") === "combobox";
    if (isField) {
      const size = parseFloat(css(el).fontSize);
      if (size < LIMITS.field - 0.01) say("small-field", el, el.value || el.placeholder || el.textContent, `${px(size)}px text, needs ${LIMITS.field}px`);
      // the field is the box a person sees: the input itself or the frame around it
      let frame = el;
      for (let i = 0; i < 3 && frame && parseFloat(css(frame).borderTopWidth) === 0 && css(frame).boxShadow === "none" && /rgba?\(0, 0, 0, 0\)/.test(css(frame).backgroundColor); i++) frame = frame.parentElement;
      const h = (frame ?? el).getBoundingClientRect().height;
      if (h < LIMITS.fieldHeight - 0.5) say("small-field", el, el.value || el.placeholder || el.textContent, `${px(h)}px tall, needs ${LIMITS.fieldHeight}px`);
      if (el.placeholder && !el.value && el.tagName === "INPUT") {
        const pen = (measure.pen ??= document.createElement("canvas").getContext("2d"));
        const s = css(el);
        pen.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
        const room = el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
        const wide = pen.measureText(el.placeholder).width;
        if (wide > room + 1) say("clipped", el, el.placeholder, `placeholder is ${px(wide)}px in ${px(room)}px`);
      }
      continue;
    }
    if (el.matches("a, button") && css(el).display.startsWith("inline") && el.parentElement.textContent.trim().length > el.textContent.trim().length + 12 && el.closest("p, [data-prose]")) continue;
    if (css(el).cursor === "help") continue; // focusable only to show its tooltip
    if (Math.min(full.width, full.height) < LIMITS.target - 0.5) say("small-target", el, el.getAttribute("aria-label") || el.textContent || el.type, `${px(full.width)}×${px(full.height)}px, needs ${LIMITS.target}`);
  }
  for (let i = 0; i < controls.length; i++) {
    for (let j = i + 1; j < controls.length; j++) {
      const a = controls[i], b = controls[j];
      if (a.layer !== b.layer || a.el.contains(b.el) || b.el.contains(a.el) || !meets(a.r, b.r)) continue;
      say("overlap", a.el, `${(a.el.textContent || a.el.type || "").trim().slice(0, 25)} × ${(b.el.textContent || b.el.ariaLabel || b.el.type || "").trim().slice(0, 25)}`, path(b.el));
    }
  }

  // --- sideways overflow --------------------------------------------------
  const area = main.getBoundingClientRect();
  for (const box of [document.scrollingElement, main, nav]) {
    if (box.scrollWidth > box.clientWidth + 1) say("sideways", box, "", `${box.scrollWidth - box.clientWidth}px wider than its frame`);
  }
  for (const el of main.querySelectorAll("*")) {
    if (el.closest("svg svg, svg *") || !shown(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || (r.left >= area.left - 1 && r.right <= area.right + 1)) continue;
    const c = cut(el, r);
    if (c && (c.left < area.left - 1 || c.right > area.right + 1) && layer(el) === main) say("sideways", el, undefined, `reaches ${px(Math.max(area.left - c.left, c.right - area.right))}px outside the page`);
  }
  return found;
}

/** Runs in the page, at the end of the scroll: the last control must not be stuck under a floating bar. */
function buried() {
  const root = document.querySelector("nav.bg-surface").parentElement;
  const main = root.querySelector("main");
  main.scrollTo({ top: main.scrollHeight, behavior: "instant" });
  const bars = [...root.children, ...main.parentElement.children]
    .filter((el) => el !== main && /fixed|absolute/.test(getComputedStyle(el).position))
    .flatMap((el) => (el.children.length ? [...el.children] : [el]))
    // the shade at the top covers what was scrolled past, not what comes last
    .filter((el) => el.getBoundingClientRect().bottom > innerHeight / 2);
  const out = [];
  for (const el of main.querySelectorAll("button, input, textarea, [role=combobox]")) {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const r = el.getBoundingClientRect();
    for (const bar of bars) {
      const b = bar.getBoundingClientRect();
      if (b.width < 2 || !bar.checkVisibility({ opacityProperty: true })) continue;
      if (Math.min(r.right, b.right) - Math.max(r.left, b.left) > 2 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 2)
        out.push({ kind: "buried", where: String(el.className).slice(0, 60), text: (el.textContent || el.placeholder || "").trim().slice(0, 40), detail: `under the floating bar at the end of the page` });
    }
  }
  main.scrollTo({ top: 0, behavior: "instant" });
  return out;
}

const NAV_ITEMS = "nav.bg-surface > div:last-child button";

async function check(combo, { server, browser, shots, only }) {
  const [width, height] = combo.window;
  const app = await open({ server, browser, width, height, zoom: combo.zoom, route, reducedMotion: true, ...(combo.filled ? FILLED : {}) });
  const { page } = app;
  const findings = [];
  try {
    await app.goto("settings");
    await page.waitForSelector(NAV_ITEMS);
    const names = await page.$$eval(NAV_ITEMS, (all) => all.map((b) => [...b.querySelectorAll("span")].map((s) => (s.children.length ? "" : s.textContent.trim())).find(Boolean)));
    for (const [i, name] of names.entries()) {
      if (only && !(String(i) === only || name.includes(only))) continue;
      await page.evaluate(([sel, n]) => document.querySelectorAll(sel)[n].click(), [NAV_ITEMS, i]);
      // two frames for React and layout, then whatever the section loads by itself
      await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 130)))));
      const here = [...(await page.evaluate(measure, LIMITS)), ...(await page.evaluate(buried))];
      for (const text of await leftInEnglish(page)) here.push({ kind: "english", where: "", text, detail: "its Arabic exists: use t()" });
      for (const f of here) findings.push({ ...f, section: name, combo: combo.name });
      if (shots) {
        const dir = join(shots, combo.name);
        await mkdir(dir, { recursive: true });
        const view = page.viewportSize();
        const tall = await page.evaluate(() => document.querySelector("nav.bg-surface").parentElement.querySelector("main").scrollHeight);
        await page.setViewportSize({ width: view.width, height: Math.min(Math.max(tall, view.height), 12_000) });
        await page.waitForTimeout(150);
        await page.screenshot({ path: join(dir, `${String(i).padStart(2, "0")}.png`) });
        await page.setViewportSize(view);
      }
    }
    for (const e of app.errors) if (e.startsWith("pageerror")) findings.push({ kind: "error", section: "", combo: combo.name, where: "", text: e, detail: "" });
    return { sections: names.length, findings };
  } finally {
    await app.close();
  }
}

const started = Date.now();
let combos = WINDOWS.flatMap((window) => ZOOMS.map((zoom) => ({ window, zoom, filled: true, name: `${window.join("x")}@${zoom}` })));
// a fresh install shows other hints and buttons: tightest and most common sizes
combos.push({ window: [960, 600], zoom: 1.3, filled: false, name: "960x600@1.3-new" }, { window: [1920, 1080], zoom: 1, filled: false, name: "1920x1080@1-new" });
if (arg("size")) combos = combos.filter((c) => c.name === arg("size"));
if (!combos.length) throw new Error(`--size must be one of the tested combinations, e.g. 960x600@1.3`);

const server = await serve();
const browser = await chromium.launch();
const queue = [...combos];
const results = [];
const worker = async () => {
  for (let c = queue.shift(); c; c = queue.shift()) {
    results.push(await check(c, { server, browser, shots: arg("shots"), only: arg("section") }));
  }
};
try {
  await Promise.all(Array.from({ length: Math.min(combos.length, Number(arg("jobs")) || Math.max(2, availableParallelism())) }, worker));
} finally {
  await browser.close();
  server.stop();
}

// one line for the same fault at several sizes
const faults = new Map();
for (const f of results.flatMap((r) => r.findings)) {
  const key = [f.kind, f.section, f.where, f.text].join("|");
  if (!faults.has(key)) faults.set(key, { ...f, at: new Set() });
  faults.get(key).at.add(f.combo);
}
const kinds = Map.groupBy([...faults.values()], (f) => f.kind);
for (const [kind, list] of kinds) {
  console.log(`\n${kind}: ${list.length}`);
  for (const f of arg("all") ? list : list.slice(0, 12)) {
    console.log(`  [${f.section}] "${f.text}" ${f.detail}\n      ${f.where}\n      at ${f.at.size === combos.length ? "every size" : [...f.at].slice(0, 5).join(", ")}${f.at.size > 5 && f.at.size < combos.length ? ` and ${f.at.size - 5} more` : ""}`);
  }
  if (!arg("all") && list.length > 12) console.log(`  … and ${list.length - 12} more (--all shows them)`);
}
const sections = Math.max(...results.map((r) => r.sections));
console.log(`\n${sections} sections × ${combos.length} sizes in ${Math.round((Date.now() - started) / 1000)} s: ${faults.size ? `${faults.size} faults` : "no faults"}`);
process.exit(faults.size ? 1 : 0);
