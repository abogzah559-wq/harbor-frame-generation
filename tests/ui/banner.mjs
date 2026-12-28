// The banners move the way Arabic is read: the next slide comes in from the left,
// the bar under the banner fills towards the left. A slide only comes once its
// picture is there, so no frame of the movement shows an empty place; its story
// is in Arabic, and so is its name, which is never a logo in another language.
//
//   pnpm build && node tests/ui/banner.mjs [part]   (SHOTS=dir keeps the frames)
import { writeFileSync } from "node:fs";
import { open } from "./harness.mjs";
import { fakeNetwork, png } from "./fake-network.mjs";

let failed = 0;
function check(name, ok, detail = "") {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `  (${detail})` : ""}`);
}
const only = process.argv[2];
const part = (name, run) => (!only || only === name ? run() : undefined);
const W = 1600;
const H = 900;
/** What the invented internet does not know is not the banner's fault. */
const own = (app) => app.errors.filter((e) => !/Failed to load resource/.test(e));
const ARABIC = /[؀-ۿ]/;
const json = (data) => ({ status: 200, contentType: "application/json", body: JSON.stringify(data) });

/** An internet where few things are easy: every fourth title has its story in
 *  Arabic, the others in English only, every ninth cannot be translated. Each has
 *  a logo in English and Japanese; every fourth also one in Arabic. */
function network() {
  const net = fakeNetwork();
  net.extra = async (address) => {
    const url = new URL(address);
    if (url.hostname === "translate.googleapis.com") {
      const text = url.searchParams.get("q");
      if (/impossible/.test(text)) return { status: 503, body: "" };
      return json([text.split("\n").map((line, i, all) => [`ترجمة: قصة طويلة عن أبطال يعودون إلى مدينتهم القديمة${i < all.length - 1 ? "\n" : ""}`, line])]);
    }
    if (url.pathname.includes("/logo-")) return { status: 200, contentType: "image/png", body: png(200, 80, () => [255, 255, 255, 255]) };
    if (url.hostname !== "api.themoviedb.org") return null;
    const own = await net.answer(url, {});
    const data = JSON.parse(own.body);
    const foreign = (x) => (x.id % 9 === 0 ? "An impossible story that no service can put into another language." : "A story that TMDB only has in English, long enough for a banner.");
    const abroad = (x) => x.id % 9 === 0 || x.id % 4 !== 0;
    for (const x of data.results ?? []) if (x.overview && abroad(x)) x.overview = foreign(x);
    if (data.overview && abroad(data)) data.overview = url.searchParams.get("language") === "en-US" ? foreign(data) : "";
    const one = url.pathname.match(/\/(\d+)\/images$/);
    if (one) {
      const asked = (url.searchParams.get("include_image_language") ?? "").split(",");
      data.logos = [
        { file_path: "/logo-en.png", iso_639_1: "en", vote_average: 9 },
        { file_path: "/logo-ja.png", iso_639_1: "ja", vote_average: 8 },
        ...(Number(one[1]) % 4 === 0 ? [{ file_path: `/logo-ar-${one[1]}.png`, iso_639_1: "ar", vote_average: 1 }] : []),
      ].filter((l) => asked.includes(l.iso_639_1));
    }
    return json(data);
  };
  return net;
}

/** What the banner's slides look like now, from left to right. */
const look = (app, root) =>
  app.page.evaluate((root) => {
    const slides = [...document.querySelectorAll(`${root} [data-slide]`)].filter((el) => el.checkVisibility({ visibilityProperty: true }));
    const box = slides[0].parentElement.getBoundingClientRect();
    return slides
      .map((el) => {
        const r = el.getBoundingClientRect();
        const picture = [...el.querySelectorAll("img")].find((i) => i.getBoundingClientRect().width > box.width * 0.5);
        return {
          name: (el.querySelector("h2, h3")?.textContent ?? "").replaceAll("ـ", ""),
          logo: [...el.querySelectorAll("img[alt]")].filter((i) => i.alt).map((i) => i.alt).join(),
          story: el.querySelector("p")?.textContent ?? "",
          place: Number(el.dataset.slide),
          x: Math.round(r.left - box.left),
          wide: Math.round(r.width),
          drawn: !!picture?.complete && picture.naturalWidth > 0 && Number(getComputedStyle(picture).opacity) === 1,
        };
      })
      .sort((a, b) => a.x - b.x);
  }, root);
const titleOf = (s) => s.name || s.logo;
const current = (slides) => slides.find((s) => s.place === 0);

/** Waits until another slide than `was` stands still in the middle. */
const arrived = (app, root, was) =>
  app.page.waitForFunction(
    ([root, was]) => {
      const slides = [...document.querySelectorAll(`${root} [data-slide]`)].filter((el) => el.checkVisibility({ visibilityProperty: true }));
      const mid = slides.find((el) => el.dataset.slide === "0");
      const name = mid?.querySelector("h2, h3")?.textContent || [...(mid?.querySelectorAll("img[alt]") ?? [])].map((i) => i.alt).join("");
      return !!name && name !== was && Math.abs(mid.getBoundingClientRect().left - mid.parentElement.getBoundingClientRect().left) < 200 && !slides.some((el) => el.getAnimations().length);
    },
    [root, was],
    { timeout: 12_000 },
  ).then(() => app.page.waitForTimeout(120));

/** The time of the current slide is over. */
const timeUp = (app) => app.page.evaluate(() => document.querySelector(".harbor-hero-fill").getAnimations()[0].finish());

/** Stops the movement as soon as it begins and goes through it frame by frame. */
async function frames(app, root, start, shots) {
  const running = app.page.evaluate(
    (root) =>
      new Promise((ok) => {
        const look = () => {
          const all = document.getAnimations().filter((a) => a.transitionProperty === "transform" && a.playState === "running" && a.effect.target.matches(`${root} [data-slide]`));
          if (all.length < 2) return requestAnimationFrame(look);
          all.forEach((a) => a.pause());
          window.__moving = all;
          ok(all.length);
        };
        look();
      }),
    root,
  );
  await start();
  await running;
  const seen = [];
  for (const [n, t] of [0, 120, 240, 360, 480, 600, 719].entries()) {
    await app.page.evaluate((t) => window.__moving.forEach((a) => (a.currentTime = t)), t);
    seen.push(await look(app, root));
    if (shots) writeFileSync(`${shots}-${n}.png`, await app.page.screenshot({ clip: { x: 0, y: 0, width: W, height: H } }));
  }
  await app.page.evaluate(() => window.__moving.forEach((a) => a.finish()));
  await app.page.waitForTimeout(900);
  return seen;
}

/** Every place of the banner is covered by a slide with its picture. */
const covered = (slides, width) => {
  let to = 0;
  for (const s of slides) {
    if (s.x + s.wide <= 0 || s.x >= width) continue;
    if (s.x > to + 1 || !s.drawn) return false;
    to = s.x + s.wide;
  }
  return to >= width - 1;
};

const HERO = '[data-scroll-anchor="hero"]';

await part("home", async () => {
  const net = network();
  const app = await open({ width: W, height: H, route: net.route, settings: { tmdbKey: "test", heroFull: true }, storage: net.signedIn });
  await app.page.waitForSelector(`${HERO} [data-slide="1"] img`, { timeout: 20_000 });
  // The first titles come from the lists; the checked ones take their place a little
  // later, and the anime last: Jikan is asked one question at a time.
  for (let was = "", still = 0; still < 16; ) {
    const now = JSON.stringify((await look(app, HERO)).map(titleOf));
    still = now === was ? still + 1 : 0;
    was = now;
    await app.page.waitForTimeout(500);
  }
  const count = await app.page.locator(`${HERO} [aria-current], ${HERO} button[aria-label*="شريحة"], ${HERO} button[aria-label*="Slide"]`).count();

  const bar = await app.page.evaluate((root) => {
    const lines = [...document.querySelectorAll(`${root} .group\\/line`)].map((b) => b.getBoundingClientRect().left);
    return { towardsLeft: lines.every((x, i) => i === 0 || x < lines[i - 1]), from: getComputedStyle(document.querySelector(".harbor-hero-fill")).transformOrigin.split(" ")[0], wide: document.querySelector(".harbor-hero-fill").offsetWidth };
  }, HERO);
  check("the lines under the banner run from right to left, and so does the bar", bar.towardsLeft && parseFloat(bar.from) === bar.wide, JSON.stringify(bar));

  const names = [];
  const stories = [];
  const seen = [];
  const note = async () => {
    const now = current(await look(app, HERO));
    names.push(titleOf(now));
    stories.push(now.story);
  };
  await note();
  for (let i = 1; i <= count; i++) {
    const before = await look(app, HERO);
    if (i === 1 || i === count) {
      const moving = await frames(app, HERO, () => timeUp(app), process.env.SHOTS && i === 1 ? `${process.env.SHOTS}/banner` : undefined);
      seen.push(...moving);
      const next = titleOf(before.find((s) => s.place === 1));
      const xs = moving.map((f) => f.find((s) => titleOf(s) === next)?.x);
      const old = moving.map((f) => f.find((s) => titleOf(s) === titleOf(current(before)))?.x);
      const label = i === 1 ? "the next slide" : "after the last slide the first one";
      check(`${label} comes in from the left`, xs[0] === -W && xs.every((x, n) => n === 0 || x > xs[n - 1]) && xs.at(-1) > -20, xs.join(" "));
      check(`${label}: the one before leaves to the right`, old[0] === 0 && old.at(-1) > W - 20, old.join(" "));
      check(`${label}: no empty place in any frame`, moving.every((f) => covered(f, W)), moving.map((f) => covered(f, W)).join(" "));
    } else {
      const was = titleOf(current(before));
      await timeUp(app);
      await arrived(app, HERO, was);
    }
    if (i < count) await note();
  }
  check("one step after the last slide is the first", titleOf(current(await look(app, HERO))) === names[0]);
  check("the banner has as many slides as lines", new Set(names).size === count && count >= 6, `${names.join(", ")}`);
  check("every slide tells its story in Arabic", stories.every((s) => ARABIC.test(s) && !/[a-z]{3}/i.test(s)), stories.map((s) => s.slice(0, 14)).join(" | "));
  check("a story in English was translated for the banner", stories.some((s) => s.startsWith("ترجمة")));
  check("every name is in Arabic", names.every((n) => ARABIC.test(n)));
  const logos = [...new Set(net.requests.filter((u) => u.includes("/logo-")).map((u) => u.match(/logo-(\w+)/)[1]))];
  check("only Arabic logos are ever fetched", logos.every((l) => l === "ar"), logos.join());

  // By hand: pulling to the right brings the next one, to the left the one before.
  const pull = async (by) => {
    const from = titleOf(current(await look(app, HERO)));
    const next = await look(app, HERO);
    await app.page.mouse.move(W / 2, 200);
    await app.page.mouse.down();
    await app.page.mouse.move(W / 2 + by / 2, 200, { steps: 6 });
    await app.page.mouse.move(W / 2 + by, 200, { steps: 6 });
    const held = await look(app, HERO);
    await app.page.mouse.up();
    await app.page.waitForTimeout(900);
    return { from, expected: titleOf(next.find((s) => s.place === (by > 0 ? 1 : -1))), to: titleOf(current(await look(app, HERO))), whole: covered(held, W) };
  };
  const right = await pull(500);
  check("pulled to the right the next slide comes", right.to === right.expected && right.whole, JSON.stringify(right));
  const left = await pull(-500);
  check("pulled to the left the one before comes back", left.to === left.expected && left.to === right.from && left.whole, JSON.stringify(left));

  // From one end of the lines to the other, and back.
  const jump = async (to) => {
    const was = titleOf(current(await look(app, HERO)));
    await app.page.evaluate((root) => {
      const rec = (window.__gap = { most: 0, way: 0, on: true });
      const tick = () => {
        const slides = [...document.querySelectorAll(`${root} [data-slide]`)].map((s) => [s.getBoundingClientRect(), s.dataset.slide]);
        let end = 0;
        for (const [r] of slides.sort((a, b) => a[0].left - b[0].left)) if (r.left <= end + 1) end = Math.max(end, r.right);
        rec.most = Math.max(rec.most, Math.round(innerWidth - end));
        const mid = slides.find(([, place]) => place === "0")[0].left;
        if (Math.abs(mid) > 50) rec.way ||= Math.sign(mid);
        if (rec.on) requestAnimationFrame(tick);
      };
      tick();
    }, HERO);
    await app.page.locator(`${HERO} .group\\/line`).nth(to).click();
    await arrived(app, HERO, was);
    return app.page.evaluate(() => ((window.__gap.on = false), window.__gap));
  };
  await jump(1);
  await jump(0);
  const over = await jump(count - 1);
  check("from the first line to the last: no empty place, in from the left", over.most <= 1 && over.way === -1, JSON.stringify(over));
  const back = await jump(0);
  check("from the last line to the first: no empty place, in from the right", back.most <= 1 && back.way === 1, JSON.stringify(back));
  check("no console errors", own(app).length === 0, own(app).slice(0, 2).join(" | "));
  await app.close();
});

await part("slow", async () => {
  // Pictures take their time: the banner stays where it is until the next one is there.
  const net = network();
  // The first one in a moment, the others much later: they are asked for ahead.
  let first = "";
  net.delay = (u) => {
    const id = u.match(/image\.tmdb\.org.*\/(b\d+)/)?.[1];
    first ||= id ?? "";
    return id ? (id === first ? 800 : 5000) : 0;
  };
  const app = await open({ width: W, height: H, route: net.route, settings: { tmdbKey: "test", heroFull: true }, storage: net.signedIn });
  await app.page.waitForFunction((root) => [...document.querySelectorAll(`${root} [data-slide="0"] img`)].some((i) => i.naturalWidth && i.getBoundingClientRect().width > innerWidth / 2 && Number(getComputedStyle(i).opacity) === 1), HERO, { timeout: 20_000 });
  const far = 4;
  await app.page.evaluate(() => {
    const rec = (window.__rec = { frames: 0, empty: 0, loading: 0 });
    const root = document.querySelector('[data-scroll-anchor="hero"]');
    const tick = () => {
      const now = [...root.querySelectorAll('[data-slide]')].filter((s) => {
        const r = s.getBoundingClientRect();
        return r.right > 1 && r.left < innerWidth - 1;
      });
      rec.frames++;
      if (now.some((s) => ![...s.querySelectorAll("img")].some((i) => i.getBoundingClientRect().width > innerWidth / 2 && i.complete && i.naturalWidth && Number(getComputedStyle(i).opacity) > 0.99))) {
        rec.empty++;
        rec.which ??= now.map((s) => `${s.dataset.slide}: ${[...s.querySelectorAll("img")].map((i) => `${i.complete} ${i.naturalWidth} ${getComputedStyle(i).opacity}`).join(" / ")}`);
      }
      if (root.querySelector(".harbor-loading, .animate-spin, .animate-pulse")) rec.loading++;
      if (rec.frames < 100000) requestAnimationFrame(tick);
    };
    tick();
  });
  const was = titleOf(current(await look(app, HERO)));
  await app.page.locator(`${HERO} .group\\/line`).nth(far).click();
  await app.page.waitForTimeout(700);
  const waiting = titleOf(current(await look(app, HERO)));
  const line = await app.page.locator(`${HERO} .group\\/line`).evaluateAll((all) => all.findIndex((b) => b.ariaCurrent === "true"));
  await arrived(app, HERO, was);
  const then = titleOf(current(await look(app, HERO)));
  const rec = await app.page.evaluate(() => window.__rec);
  check("a slide whose picture is still on its way does not come yet", waiting === was, `${was} → ${waiting}`);
  check("the lines answer to the press at once", line === far, `${line}`);
  check("it comes when the picture is there", then !== was, then);
  check("no frame without a picture, none with a loading sign", rec.empty === 0 && rec.loading === 0, JSON.stringify(rec));
  await app.close();
});

for (const [view, root] of [["movies", ".harbor-bleed-stremio"], ["shows", "main"]]) {
  await part(view, async () => {
    const net = network();
    const app = await open({ width: W, height: H, route: net.route, settings: { tmdbKey: "test" }, storage: net.signedIn });
    await app.goto(view);
    await app.page.locator(`${root} [data-slide="1"] img:visible`).first().waitFor({ timeout: 20_000 });
    await app.page.waitForTimeout(3500);
    if (process.env.SHOTS) await app.page.screenshot({ path: `${process.env.SHOTS}/${view}.png` });
    const slides = await look(app, root);
    const [mid, next] = [current(slides), slides.find((s) => s.place === 1)];
    check(`${view}: the next slide waits on the left`, next.x < mid.x, `${next.x} < ${mid.x}`);
    const moving = await frames(app, root, () => app.page.locator(".group\\/line:visible").nth(1).click());
    const xs = moving.map((f) => f.find((s) => titleOf(s) === titleOf(next))?.x);
    check(`${view}: it comes in to the right`, xs.every((x, n) => n === 0 || x > xs[n - 1]), xs.join(" "));
    check(`${view}: names in Arabic`, slides.every((s) => ARABIC.test(titleOf(s))), slides.map(titleOf).join(", "));
    // The day decides which films these are. One whose story nobody can put into Arabic has
    // none, rather than one in English. Film 116 is 1116 on the network.
    const untold = (s) => (1000 + Number(titleOf(s).match(/\d+/)[0])) % 9 === 0;
    if (view === "movies") check("movies: stories in Arabic", slides.every((s) => (untold(s) ? s.story === "" : ARABIC.test(s.story) && !/[a-z]{4}/i.test(s.story))), slides.map((s) => s.story.slice(0, 12)).join(" | "));
    check(`${view}: no console errors`, own(app).length === 0, own(app).slice(0, 2).join(" | "));
    await app.close();
  });
}

process.exit(failed ? 1 : 0);
