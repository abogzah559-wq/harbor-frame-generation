// Pages with a picture of their own, and what Harbor says and offers on them.
//
//   node tests/ui/pages.mjs
import { fakeNetwork } from "./fake-network.mjs";
import { open } from "./harness.mjs";
import { decode } from "./pixels.mjs";

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `  (${detail})` : ""}`);
};
const DAY = 86_400_000;
const net = fakeNetwork();
const asked = [];
const route = (req) => {
  asked.push(decodeURIComponent(req.url));
  return net.route(req);
};
const film = (n) => ({ id: `tmdb:movie:${1000 + n}`, type: "movie", name: `فيلم رقم ${n}`, releaseInfo: "2024" });
const series = (n) => ({ id: `tmdb:tv:${2000 + n}`, type: "series", name: `مسلسل رقم ${n}`, releaseInfo: "2024" });

for (const [width, height] of [[1920, 1080], [1280, 720]]) {
  const app = await open({
    width, height, route, settings: { tmdbKey: "k" },
    storage: {
      "harbor.moviewatched.v1": JSON.stringify(["tmdb:movie:1001", "tmdb:movie:1003"]),
      "harbor.resume": JSON.stringify({ "tmdb:tv:2031|s1e3": { ms: 900_000, t: Date.now() - 20 * DAY }, "tmdb:tv:2032|s1e3": { ms: 900_000, t: Date.now() - DAY } }),
    },
  });
  const { page } = app;
  const at = (name) => `${width}: ${name}`;
  const box = (sel) => page.locator(sel).filter({ visible: true })[sel.includes("banner") ? "last" : "first"]().evaluate((el) => (({ x, y, width, height }) => ({ x, y, width, height }))(el.getBoundingClientRect()));
  await page.waitForFunction(() => window.harbor?.navigate);
  await page.locator(".harbor-hero-full .overflow-hidden").first().waitFor();
  const front = await box(".harbor-hero-full .overflow-hidden");

  // Every row of the front page, down to its end.
  const rows = await page.evaluate(async () => {
    const main = document.querySelector("main");
    const seen = new Set();
    for (let still = 0; still < 4; ) {
      for (const row of main.querySelectorAll("[data-scroll-anchor]")) seen.add(row.dataset.scrollAnchor);
      const before = main.scrollTop;
      main.scrollBy(0, 1400);
      await new Promise((d) => setTimeout(d, 150));
      still = main.scrollTop === before ? still + 1 : 0;
    }
    return [...seen];
  });
  const arabic = rows.filter((r) => /^arabic/.test(r));
  check(at("the front page has no rows of Arabic titles"), rows.length > 3 && arabic.length === 0, `${rows.length} rows${arabic.length ? `: ${arabic}` : ""}`);

  const isBlack = async () => {
    const b = await box("[data-page-banner]");
    const shot = decode(await page.screenshot({ clip: { x: b.x, y: b.y + b.height - 2, width: b.width, height: 2 } }));
    const under = await page.evaluate(() => {
      const c = document.createElement("canvas").getContext("2d");
      c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--color-canvas");
      c.fillRect(0, 0, 1, 1);
      return [...c.getImageData(0, 0, 1, 1).data];
    });
    let most = 0;
    for (let x = 0; x < shot.width; x += 40) shot.at(x, 1).slice(0, 3).forEach((v, i) => (most = Math.max(most, Math.abs(v - under[i]))));
    return most;
  };

  // A folder of titles.
  await page.evaluate(() => document.querySelector("main").scrollTo(0, 0));
  await page.waitForFunction(() => {
    const card = [...document.querySelectorAll("[data-scroll-anchor] .harbor-tile")].find((e) => e.getBoundingClientRect().height > 50);
    if (!card) document.querySelector("main").scrollBy(0, 500);
    return !!card;
  }, null, { polling: 200, timeout: 15_000 });
  await page.locator("[data-scroll-anchor] .harbor-tile").first().click();
  await page.locator("[data-page-banner] h1, [data-page-banner] img").first().waitFor();
  await page.waitForTimeout(1500);
  const folder = await box("[data-page-banner]");
  check(at("a collection is as large as the front page"), folder.height === front.height && folder.width === front.width && folder.y <= 0, `${folder.width}x${Math.round(folder.height)}, front ${front.width}x${Math.round(front.height)}`);
  const off = await isBlack();
  check(at("its picture ends in the colour of the page"), off <= 3, `off by ${off}`);
  await page.locator("[data-page-banner]").getByRole("button", { name: "فاجئني" }).click();
  await page.waitForFunction(() => [...document.querySelectorAll("h1")].some((h) => h.checkVisibility() && /رقم \d+/.test(h.textContent)), null, { timeout: 6000 }).catch(() => {});
  const picked = await page.evaluate(() => [...document.querySelectorAll("h1")].filter((h) => h.checkVisibility()).at(-1)?.textContent ?? "");
  check(at("it picks a title of its own"), /رقم \d+/.test(picked), picked);

  // A series of films, two of its three watched.
  await app.show({ kind: "collection", id: 1241 });
  await page.locator("[data-series-progress]").waitFor();
  await page.waitForTimeout(600);
  const films = await box("[data-page-banner]");
  const filmsOff = await isBlack();
  check(at("so is a series of films"), films.height === front.height && filmsOff <= 3, `${films.width}x${films.height}, off by ${filmsOff}`);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/films-${width}.png` });
  check(at("which knows how far the viewer is"), (await page.locator("[data-series-progress]").getAttribute("data-series-progress")) === "2/3");
  check(at("and says so on its button"), /كمّل السلسلة/.test((await page.locator("[data-series-progress] button").textContent()).replace(/ـ/g, "")));
  await page.locator("[data-series-progress] button").click();
  const goesOn = await page.waitForFunction(() => [...document.querySelectorAll("h1, p")].some((h) => h.checkVisibility() && h.textContent.includes("فيلم رقم 2") && !h.closest("[data-series-progress], button")), null, { timeout: 12_000 }).then(() => true, () => false);
  check(at("and goes on with the first one they have not"), goesOn);

  // When a film would end.
  await app.show({ kind: "meta", meta: film(12) });
  const ends = page.locator("[data-ends-at]").filter({ visible: true }).last();
  await ends.waitFor();
  const said = await ends.textContent();
  const length = await page.evaluate(() => [...document.querySelectorAll("[data-facts]")].filter((e) => e.checkVisibility()).at(-1).textContent);
  const minutes = Number(/(\d+) دق/.exec(length)?.[1] ?? 0) + (/ساعتان/.test(length) ? 120 : /ساعة/.test(length) ? 60 : 0);
  const wanted = [0, 1].map((m) => new Date(Date.now() + (minutes - m) * 60_000).toLocaleTimeString("ar-SA-u-ca-gregory-nu-latn", { hour: "numeric", minute: "2-digit" }));
  check(at("a film says when it would end"), wanted.some((w) => said.includes(w)), `${said}, ${minutes} minutes`);

  // Back after a while, and after a day.
  await app.show({ kind: "meta", meta: series(31) });
  const last = page.locator("[data-last-time]").filter({ visible: true });
  await last.waitFor({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(800);
  const told = (await last.count()) ? await last.first().textContent() : "";
  check(at("a series left weeks ago says what the last episode was"), /م1 ح3/.test(told) && /تتصاعد الأحداث/.test(told), told.slice(0, 90));
  await app.show({ kind: "meta", meta: series(32) });
  await page.waitForTimeout(2500);
  check(at("one left yesterday does not"), (await last.count()) === 0);

  // A film that is over in time.
  await app.show({ kind: "discover" });
  await page.getByRole("radio", { name: "ساعة ونصف" }).click();
  asked.length = 0;
  await page.locator("main button", { hasText: "فاجئني" }).filter({ visible: true }).last().click();
  await page.waitForTimeout(1500);
  check(at("an hour and a half asks for films of that length"), asked.some((u) => /discover\/movie/.test(u) && /with_runtime\.lte=95/.test(u)));
  check(at("no errors"), !app.errors.some((e) => e.startsWith("pageerror")), app.errors.filter((e) => e.startsWith("pageerror")).join("; "));
  await app.close();
}
process.exit(failed ? 1 : 0);
