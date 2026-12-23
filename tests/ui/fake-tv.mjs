// A made-up TV playlist with a programme guide and a day of football, on top of
// fake-network.mjs: `net.extra = tv.extra`, and `tv.settings` in the settings.
import { picture } from "./fake-network.mjs";

const GROUPS = { "رياضة": "رياضية", "أفلام": "الأفلام", "أخبار": "الإخبارية", "أطفال": "الأطفال", "وثائقي": "الوثائقية" };
const FAMOUS = ["beIN SPORTS 1", "beIN SPORTS 2", "MBC 1", "MBC 2", "MBC Action", "MBC Drama", "Al Jazeera", "Al Arabiya", "SSC 1", "SSC 2", "Rotana Cinema", "National Geographic", "BBC News", "CNN International", "Sky News", "ESPN", "Discovery Channel", "Cartoon Network"];
const channels = [
  ...FAMOUS.map((name, i) => ({ name, group: Object.keys(GROUPS)[i % 5] })),
  ...Object.entries(GROUPS).flatMap(([group, name]) => Array.from({ length: 12 }, (_, i) => ({ name: `القناة ${name} ${i + 1}`, group }))),
].map((c, i) => ({ ...c, id: `ch${i}.test`, logo: i % 4 ? `https://pics.test/logo/${i}.png` : "" }));

const m3u = () =>
  `#EXTM3U url-tvg="https://tv.test/guide.xml"\n${channels.map((c) => `#EXTINF:-1 tvg-id="${c.id}" tvg-name="${c.name}" tvg-logo="${c.logo}" group-title="${c.group}",${c.name}\nhttps://tv.test/live/${c.id}.ts`).join("\n")}\n`;

const stamp = (ms) => `${new Date(ms).toISOString().replace(/[-:T]/g, "").slice(0, 14)} +0000`;
const SHOWS = ["نشرة الأخبار", "فيلم السهرة", "استوديو التحليل", "أسرار المحيط", "مغامرات الأصدقاء", "حوار خاص مع ضيف المساء", "المطبخ العربي"];
const MINUTES = [30, 60, 90, 45, 120, 25, 60];
function guide(now) {
  const first = Math.floor(now / 3_600_000) * 3_600_000 - 4 * 3_600_000;
  const rows = channels.filter((_, i) => i % 7 !== 5).flatMap((c, i) => {
    const out = [];
    for (let at = first, n = i; at < first + 20 * 3_600_000; n++) {
      const end = at + MINUTES[n % 7] * 60_000;
      out.push(`<programme start="${stamp(at)}" stop="${stamp(end)}" channel="${c.id}"><title>${SHOWS[n % 7]}</title><desc>حلقة جديدة من ${SHOWS[n % 7]}.</desc></programme>`);
      at = end;
    }
    return out;
  });
  return `<?xml version="1.0"?><tv>${channels.map((c) => `<channel id="${c.id}"><display-name>${c.name}</display-name></channel>`).join("")}${rows.join("")}</tv>`;
}

const TEAMS = [["Al Hilal", "HIL"], ["Al Nassr", "NAS"], ["Al Ittihad", "ITT"], ["Al Ahli", "AHL"], ["Liverpool", "LIV"], ["Arsenal", "ARS"], ["Chelsea", "CHE"], ["Manchester City", "MNC"]];
const side = (i, home, score) => ({ homeAway: home ? "home" : "away", score, team: { displayName: TEAMS[i][0], abbreviation: TEAMS[i][1], logo: `https://pics.test/logo/${40 + i}.png` } });
const STATES = [["in", "63'", 0], ["pre", "Scheduled", 3], ["post", "FT", -5], ["in", "HT", -1]];
const games = (now) =>
  STATES.map(([state, detail, hours], i) => {
    const date = new Date(now + hours * 3_600_000).toISOString();
    const status = { displayClock: detail, period: 2, type: { state, detail, shortDetail: detail, completed: state === "post" } };
    return { id: `g${i}`, date, status, competitions: [{ id: `g${i}`, date, status, competitors: [side(i * 2, true, state === "pre" ? "" : "2"), side(i * 2 + 1, false, state === "pre" ? "" : "1")] }] };
  });

export const tv = {
  channels,
  settings: { iptvPlaylists: [{ id: "tv", name: "قنواتي", url: "https://tv.test/list.m3u", epgUrl: "https://tv.test/guide.xml", kind: "m3u" }] },
  extra(url) {
    if (url.startsWith("https://tv.test/list.m3u")) return { status: 200, contentType: "audio/x-mpegurl", body: m3u() };
    if (url.startsWith("https://tv.test/guide.xml")) return { status: 200, contentType: "text/xml", body: guide(Date.now()) };
    if (url.includes("site.api.espn.com") && url.endsWith("/scoreboard")) return { status: 200, contentType: "application/json", body: JSON.stringify({ events: /ksa\.1|eng\.1/.test(url) ? games(Date.now()) : [] }) };
    if (url.includes("a.espncdn.com") || url.startsWith("https://pics.test/logo/")) return { status: 200, contentType: "image/png", body: picture(url.length + Number(url.match(/(\d+)\.png/)?.[1] ?? 0), 80, 80) };
    return null;
  },
};
