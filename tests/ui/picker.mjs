// The page of the sources: the wide picture of what is played in the middle on
// top, its name, where it belongs, its story, then the sources in one column.
// What an addon says in place of a source is never a source: it is told once,
// in Arabic, above the list.
//
//   pnpm build && node tests/ui/picker.mjs [part]   (SHOTS=dir keeps pictures)
import { writeFileSync } from "node:fs";
import { fakeNetwork, png } from "./fake-network.mjs";
import { CURRENT, open } from "./harness.mjs";

let failed = 0;
function check(name, ok, detail = "") {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `  (${detail})` : ""}`);
}
const only = process.argv[2];
const part = (name, run) => (!only || only === name ? run() : undefined);
const json = (v) => ({ status: 200, contentType: "application/json", body: JSON.stringify(v) });
const image = (w, h, [r, g, b]) => ({ status: 200, contentType: "image/png", body: png(w, h, (x, y) => [(r + (x * 90) / w) | 0, (g + (y * 90) / h) | 0, b, 255]) });

const LONG = "The.Long.Name.Of.A.Series.That.Goes.On.And.On.S01E01.2160p.NF.WEB-DL.DDP5.1.Atmos.DV.HDR10+.H.265-GROUPNAME.mkv";
const from = (name, file, more = {}) => ({ name, title: `${file}\n👤 210 💾 8.2 GB ⚙️ ExampleSite`, behaviorHints: { filename: file }, ...more });
const GOOD = {
  torrentio: [
    from("[RD+] Torrentio\n4k", LONG, { url: "https://torrentio.test/1.mkv" }),
    from("[RD+] Torrentio\n1080p", "The.Series.S01E01.1080p.BluRay.x264.DTS-HD.MA.5.1-GRP.mkv", { url: "https://torrentio.test/2.mkv" }),
    from("Torrentio\n720p", "The.Series.S01E01.720p.WEBRip.x264.AAC-GRP.mkv", { infoHash: "a".repeat(40) }),
  ],
  comet: [from("[RD⚡] Comet 1080p", "The.Series.S01E01.MULTi.1080p.WEB-DL.H264-OTHER.mkv", { url: "https://comet.test/3.mkv" })],
};
const SAID = {
  badKey: [{ name: "[❌] Comet", title: "Invalid Real-Debrid ApiKey", description: "Invalid Real-Debrid ApiKey", url: "https://comet.test/e.mp4" }],
  refused: [{ name: "Torrentio\nRD error", title: "Invalid RealDebrid ApiKey/Token!", url: "https://torrentio.test/e.mp4" }],
  error: [{ name: "[RD error] Torrentio", title: "Failed to get streams from Real-Debrid", externalUrl: "https://torrentio.test/" }],
};
const addon = (id, name) => ({
  id: `${id}.test`,
  transportUrl: `https://${id}.test/manifest.json`,
  manifest: { id: `${id}.test`, version: "1.0.0", name, resources: ["stream"], types: ["movie", "series"], idPrefixes: ["tt"] },
});
const ADDONS = [addon("torrentio", "Torrentio"), addon("comet", "Comet")];
const SERIES = { id: "tt0000101", type: "series", name: "السلسلة", releaseInfo: "2024–", poster: "https://pics.test/tall/1.png", background: "https://pics.test/wide/1.png", description: "قصة السلسلة كاملة بالعربي." };
const SERIES_STORY = "قصة السلسلة كاملة بالعربي.";
const EPISODE = {
  season: 1, episode: 1, name: "البداية", still: "https://pics.test/still/1.png",
  overview: "تصل عائلة صغيرة إلى مدينة ساحلية بعد سنوات من الغياب، وتكتشف في ليلتها الأولى سرًا قديمًا يقلب حياتها رأسًا على عقب.",
};

async function start({ answers, settings = {}, meta = SERIES, episode = EPISODE, size = [1920, 1080], intent = "play", slow = 0, picture = true, videos, subtitles }) {
  const net = fakeNetwork();
  net.extra = (address) => {
    const u = new URL(address);
    if (u.hostname === "pics.test") {
      if (u.pathname.startsWith("/tall")) return image(400, 600, [150, 40, 40]);
      if (u.pathname.startsWith("/still")) return image(1280, 720, [30, 90, 140]);
      if (u.pathname.startsWith("/small")) return image(400, 225, [30, 90, 140]);
      return image(1920, 1080, [40, 60, 90]);
    }
    if (subtitles && u.hostname.startsWith("opensubtitles")) return json({ subtitles });
    if (videos && u.hostname === "v3-cinemeta.strem.io") return json({ meta: { id: meta.id, type: "series", name: meta.name, videos } });
    // Every addon, those that come with the app too.
    if (answers.silent && u.pathname.includes("/stream/")) return { status: 504, contentType: "text/plain", body: "" };
    const own = u.hostname.match(/^(torrentio|comet)\.test$/)?.[1];
    if (!own) return null;
    if (u.pathname.endsWith("manifest.json")) return json(ADDONS.find((a) => a.transportUrl.includes(own)).manifest);
    return json({ streams: answers[own] ?? [] });
  };
  net.delay = (u) => (/(torrentio|comet)\.test\/stream/.test(u) ? slow : 0);
  const app = await open({
    width: size[0], height: size[1], route: net.route,
    settings: { streamFilterLevel: "off", pickerLayout: "stremio", ...settings },
    storage: { "harbor.addons.seeded.v1": "1", "harbor.installed-addons": JSON.stringify(ADDONS) },
  });
  await app.page.waitForFunction(() => window.harbor?.navigate);
  if (!(await app.show({ kind: "picker", meta, episode: episode ?? undefined, intent }))) throw new Error("no page");
  if (picture) await app.page.waitForSelector("[data-picture] img", { timeout: 15_000 });
  return { ...app, net };
}
const shot = async (app, name) => process.env.SHOTS && writeFileSync(`${process.env.SHOTS}/${name}.png`, await app.page.screenshot());
const sources = (app) => app.page.locator("[data-source]");
const own = (app) => app.errors.filter((e) => !/Failed to load resource/.test(e));

/** Where the parts of the page are. */
const places = (app) =>
  app.page.evaluate(() => {
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), mid: Math.round(r.left + r.width / 2) };
    };
    const main = [...document.querySelectorAll("main")].at(-1);
    const head = main.querySelector("header");
    const shown = [...main.querySelectorAll("[data-picture] img")].at(-1);
    return {
      page: main.clientWidth / 2,
      wide: innerWidth,
      high: innerHeight,
      over: main.scrollWidth - main.clientWidth,
      picture: box(main.querySelector("[data-picture]")),
      form: shown.naturalWidth / shown.naturalHeight,
      sharp: shown.naturalWidth / shown.getBoundingClientRect().width,
      title: box(head.querySelector("h1")),
      titleText: head.querySelector("h1").textContent.replaceAll("ـ", ""),
      line: box(head.querySelector("h1 ~ p")),
      lineText: head.querySelector("h1 ~ p").textContent,
      row: box(main.querySelector("[data-source]")),
    };
  });

for (const size of [[1280, 720], [1920, 1080], [2560, 1440]]) {
  await part("place", async () => {
    const app = await start({ answers: GOOD, size });
    await sources(app).nth(3).waitFor({ timeout: 15_000 });
    await app.page.waitForTimeout(1200);
    const at = await places(app);
    const label = size.join("×");
    const near = (x) => Math.abs(x - at.page) <= 2;
    check(`${label}: picture, name, line and list are in the middle`, [at.picture, at.title, at.line, at.row].every((b) => near(b.mid)), JSON.stringify([at.page, at.picture.mid, at.title.mid, at.line.mid, at.row.mid]));
    check(`${label}: from top to bottom`, at.picture.y < at.title.y && at.title.y < at.line.y && at.line.y < at.row.y);
    check(`${label}: the picture is wide and no tall poster`, [at.picture.w / at.picture.h, at.form].every((x) => Math.abs(x - 16 / 9) < 0.02), `${at.picture.w}×${at.picture.h}`);
    check(`${label}: the picture of the episode, sharp`, app.net.requests.some((u) => u.includes("/still/")) && at.sharp >= 1, at.sharp.toFixed(2));
    check(`${label}: the first source is in the window without scrolling`, at.row.y + at.row.h / 2 < at.high, `${at.row.y} of ${at.high}`);
    check(`${label}: name of the episode, then the series, season and episode`, at.titleText === "البداية" && /السلسلة · .*1.*1/.test(at.lineText), `${at.titleText} / ${at.lineText}`);
    check(`${label}: nothing is wider than the page`, at.over <= 0, `${at.over}`);
    await shot(app, `picker-${size[0]}`);
    check(`${label}: no console errors`, own(app).length === 0, own(app).slice(0, 2).join(" | "));
    await app.close();
  });
}

await part("words", async () => {
  const app = await start({ answers: GOOD });
  await sources(app).nth(3).waitFor({ timeout: 15_000 });
  const rows = await sources(app).evaluateAll((all) => all.map((r) => [...r.querySelectorAll("li")].map((l) => l.title)));
  const order = ["الحجم", "الصوت", "اللغات", "الترميز", "المشاركون"];
  check("every row tells its facts in the same order", rows.every((r) => r.length > 1 && r.every((w, i) => order.indexOf(w) > (i ? order.indexOf(r[i - 1]) : -1))), rows.map((r) => r.join(" ")).join(" | "));
  const words = await sources(app).evaluateAll((all) =>
    all.map((r) => {
      const c = r.cloneNode(true);
      c.querySelectorAll("[data-file], .sr-only").forEach((e) => e.remove());
      return c.innerText ?? c.textContent;
    }),
  );
  const LATIN = /\b(?!GB|MB|WEB|DL|WEBRip|BluRay|REMUX|Dolby|Atmos|Digital|Vision|DTS|HD|HDR10|AAC|Torrentio|Comet|x26|H26|HEVC|AVC|ExampleSite|\d)[A-Za-z]{2,}/;
  check("only names and units are in Latin letters", words.every((w) => !LATIN.test(w)), words.map((w) => w.match(LATIN)?.[0]).filter(Boolean).join());
  const cut = await app.page.evaluate(() => [...document.querySelectorAll("[data-source] *")].filter((e) => !e.matches("[data-file], [data-file] *") && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === "ellipsis").length);
  check("nothing but the name of the file is ever shortened", cut === 0, `${cut}`);
  await app.close();
});

await part("languages", async () => {
  const LATIN = /[A-Za-z]{2,}/;
  // One of the sources speaks another language, so the page offers to leave it out.
  const answers = { ...GOOD, torrentio: [GOOD.torrentio[0], from("[RD+] Torrentio\n720p", "The.Series.S01E01.ITALIAN.720p.WEBRip.x264.AAC-GRP.mkv", { url: "https://torrentio.test/9.mkv" })] };
  for (const size of [[960, 600], [1280, 800], [1920, 1080]]) {
    const app = await start({ answers, size, settings: { ...CURRENT, pickerLayout: "condensed", preferredLanguages: ["Arabic", "English", "Japanese", "French"], preferredAudioLangs: ["Korean"], subtitlePreselect: true }, subtitles: ["eng", "ara", "pob", "scc", "mon"].map((lang, i) => ({ id: String(i), lang, url: `https://subs.test/${i}.srt` })) });
    const label = size.join("×");
    const pill = app.page.locator("button[aria-pressed]", { hasText: "فقط" }).first();
    await pill.waitFor({ timeout: 15_000 });
    await app.page.waitForTimeout(1000);
    const said = await pill.innerText();
    check(`${label}: the languages of the list are named in Arabic`, said.includes("العربية، الإنجليزية") && !LATIN.test(said), said);
    await pill.scrollIntoViewIfNeeded();
    await shot(app, `picker-languages-${size[0]}`);
    await app.page.getByRole("button", { name: "تشغيل", exact: true }).first().click();
    const side = app.page.locator("aside:visible button").filter({ hasText: /\d/ });
    await side.nth(4).waitFor({ timeout: 15_000 });
    const names = (await side.allInnerTexts()).join(" ");
    check(`${label}: so are those of the subtitles before the start`, ["الإنجليزية", "العربية", "البرتغالية (البرازيل)", "المنغولية"].every((n) => names.includes(n)) && !LATIN.test(names), names.replaceAll("\n", " "));
    await shot(app, `picker-subtitles-${size[0]}`);
    await app.close();
  }
});

await part("notice", async () => {
  // An addon with a refused key, another that works.
  const app = await start({ answers: { torrentio: GOOD.torrentio.slice(2), comet: SAID.badKey } });
  await sources(app).first().waitFor({ timeout: 15_000 });
  await app.page.waitForTimeout(1500);
  const notices = app.page.locator("main section[role=status]");
  const text = await notices.first().innerText();
  await shot(app, "picker-bad-key");
  check("a refused key is told once, in Arabic", (await notices.count()) === 1 && /مفتاح Real-Debrid في إضافة Comet غير مقبول/.test(text), text.replaceAll("\n", " / "));
  check("and it is not a source", (await sources(app).count()) === 1 && !/ApiKey|❌/.test(await app.page.locator("main").last().innerText()));
  check("it leads to where the addon is set up", (await notices.getByRole("button", { name: "افتح الإضافات" }).count()) === 1);
  await app.close();

  // The service that refuses the key: its sources are left out in every addon, until the viewer says otherwise.
  const token = await start({ answers: { torrentio: SAID.refused, comet: GOOD.comet } });
  const told = token.page.locator("main section[role=status]");
  await told.waitFor({ timeout: 15_000 });
  await token.page.waitForTimeout(1500);
  const why = (await told.innerText()).replaceAll("\n", " / ");
  check("so is the message of Torrentio, and the sources of that service go", (await sources(token).count()) === 0 && /مفتاح Real-Debrid في إضافة Torrentio غير مقبول/.test(why), why);
  await shot(token, "picker-refused");
  await told.getByRole("button", { name: "اعرضها مع ذلك" }).click();
  await sources(token).first().waitFor({ timeout: 15_000 });
  check("the viewer can have them all the same", (await sources(token).count()) === 1);
  await token.close();

  // The same addon says that it failed, and nothing else has the title.
  const none = await start({ answers: { torrentio: SAID.error, comet: [] } });
  const only = none.page.locator("main section[role=status]");
  await only.waitFor({ timeout: 15_000 });
  await none.page.waitForTimeout(1500);
  await shot(none, "picker-only-error");
  const said = await only.innerText();
  check("an addon that failed is told in Arabic, not listed", (await sources(none).count()) === 0 && /تعذّر على إضافة Torrentio/.test(said) && !/الأسفل/.test(said), said.replaceAll("\n", " / "));
  check("nothing in English is left on the page", !/RD error|Failed to get/.test(await none.page.locator("main").last().innerText()));
  await none.close();

  // No addon answers at all: that is not the same as having nothing.
  const answers = { ...GOOD, silent: true };
  const quiet = await start({ answers });
  const page = quiet.page.locator("main").last();
  await page.getByText("لم تستجب الإضافات").waitFor({ timeout: 20_000 });
  check("addons that do not answer are not taken for addons without sources", !/لا توجد مصادر/.test(await page.innerText()));
  await shot(quiet, "picker-silent");
  answers.silent = false;
  await page.locator(".empty-state").getByRole("button", { name: "تحديث" }).click();
  await sources(quiet).first().waitFor({ timeout: 15_000 });
  check("and asking again brings them", (await sources(quiet).count()) > 0);
  await quiet.close();
});

await part("poster", async () => {
  // A film that comes with its tall poster only.
  const film = { ...SERIES, id: "tt0000102", type: "movie", background: undefined, releaseInfo: "2024" };
  const app = await start({ answers: GOOD, meta: film, episode: null, picture: false });
  await sources(app).first().waitFor({ timeout: 15_000 });
  await app.page.waitForTimeout(1500);
  const forms = await app.page.locator("main [data-picture] img").evaluateAll((all) => all.map((i) => i.naturalWidth / i.naturalHeight));
  check("a film without a wide picture has no empty frame", (await app.page.locator("[data-picture]").count()) === 0);
  check("a tall poster never takes the place of the wide picture", forms.every((f) => f > 1.5), forms.join() || "no picture");
  await shot(app, "picker-film");
  await app.close();
});

await part("story", async () => {
  // An episode has its own story or none; a film has the film's.
  const page = async (o) => {
    const app = await start({ answers: GOOD, ...o });
    await sources(app).first().waitFor({ timeout: 15_000 });
    await app.page.waitForTimeout(1500);
    const said = await app.page.locator("main header").last().innerText();
    const waiting = await app.page.locator("[data-story-waiting]").count();
    await shot(app, `picker-story-${o.name}`);
    await app.close();
    return { said, waiting };
  };
  const own = await page({ name: "own" });
  check("an episode: its own story, not the one of the series", own.said.includes(EPISODE.overview) && !own.said.includes(SERIES_STORY));
  const bare = await page({ name: "none", episode: { season: 1, episode: 1, name: "البداية" } });
  check("an episode without a story: none at all", !bare.said.includes(SERIES_STORY) && bare.waiting === 0, bare.said.replaceAll("\n", " / "));
  const copied = await page({ name: "copied", episode: { ...EPISODE, overview: SERIES_STORY } });
  check("an episode that an addon gave the story of the series: none at all", !copied.said.includes(SERIES_STORY));
  const videos = [{ id: "tt0000101:1:1", season: 1, episode: 1, title: "البداية", overview: EPISODE.overview, thumbnail: EPISODE.still }];
  const late = await page({ name: "late", episode: { season: 1, episode: 1 }, videos });
  check("an episode opened without its story: it is looked up", late.said.includes(EPISODE.overview) && late.said.includes("البداية"), late.said.replaceAll("\n", " / "));
  const film = await page({ name: "film", meta: { ...SERIES, id: "tt0000103", type: "movie", releaseInfo: "2024" }, episode: EPISODE });
  check("a film: its own story and no season, also one played as an episode", film.said.includes(SERIES_STORY) && !film.said.includes(EPISODE.overview) && !/الموسم|الحلقة/.test(film.said), film.said.replaceAll("\n", " / "));
});

await part("small", async () => {
  // Many pictures of episodes are only 400 pixels wide.
  const app = await start({ answers: GOOD, episode: { ...EPISODE, still: "https://pics.test/small/1.png" } });
  await sources(app).first().waitFor({ timeout: 15_000 });
  await app.page.waitForTimeout(1500);
  const width = await app.page.locator("[data-picture] img").evaluateAll((all) => all.map((i) => i.naturalWidth));
  check("a small picture of the episode gives way to the title's own", width.length > 0 && width.every((w) => w >= 1280), width.join());
  await app.close();
});

await part("waiting", async () => {
  const app = await start({ answers: GOOD, slow: 4000 });
  await app.page.waitForTimeout(900);
  const before = await places(app);
  await shot(app, "picker-waiting");
  check("while the addons are asked the places of the sources are there", (await app.page.locator("main .harbor-loading:visible").count()) > 4);
  await sources(app).first().waitFor({ timeout: 15_000 });
  await app.page.waitForTimeout(600);
  const after = await places(app);
  check("nothing above moves when the sources come", ["picture", "title", "line"].every((k) => before[k].y === after[k].y), JSON.stringify([before.title, after.title]));
  await app.close();
});

await part("dialogs", async () => {
  const dialog = (app) => app.page.locator("main[role=dialog]");
  const looks = async (app, name) => {
    const seen = await dialog(app).evaluate((el) => ({
      // The colours of a picture, not an empty canvas.
      drawn: [...el.querySelectorAll("canvas")].some((c) => [...c.getContext("2d").getImageData(c.width >> 1, c.height >> 1, 1, 1).data].at(-1) > 200),
      named: document.getElementById(el.getAttribute("aria-labelledby"))?.textContent,
      out: [...el.querySelectorAll("h1, p, li, button")].filter((x) => { const r = x.getBoundingClientRect(); return r.left < 16 || r.right > innerWidth - 16 || r.top < 0; }).length,
    }));
    check(`${name}: on the title's own colours, with a name, all of it inside the window`, seen.drawn && !!seen.named && !seen.out, JSON.stringify(seen));
  };
  for (const size of [[960, 600], [1920, 1080]]) {
    const app = await start({ answers: GOOD, size });
    const row = app.page.locator("[data-source]", { hasText: "720p" }).first();
    await row.waitFor({ timeout: 15_000 });
    await row.locator("button").first().click();
    await dialog(app).waitFor({ timeout: 8000 });
    await app.page.waitForTimeout(700);
    await shot(app, `picker-p2p-${size[0]}`);
    await looks(app, `torrent question ${size[0]}`);
    await app.page.keyboard.press("Escape");
    await sources(app).first().waitFor({ timeout: 5000 });
    check(`Escape goes back to the sources ${size[0]}`, (await dialog(app).count()) === 0);
    await app.close();
  }
});

process.exit(failed ? 1 : 0);
