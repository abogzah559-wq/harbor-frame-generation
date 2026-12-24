// A debrid subscription that ended: its servers go, the picker says why, and
// they come back after renewing. The debrid service and the addon are stand-ins.
//
//   node tests/ui/debrid-status.mjs [folder for screenshots]
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fakeNetwork } from "./fake-network.mjs";
import { open } from "./harness.mjs";

const shots = process.argv[2];
if (shots) await mkdir(shots, { recursive: true });

const day = 86_400_000;
let paidUntil = Date.now() - 12 * day;
let refused = false;
const json = (v) => ({ status: 200, contentType: "application/json", body: JSON.stringify(v) });
const stream = (name, file, more) => ({ name, title: `${file}\n💾 8.2 GB 👤 210`, behaviorHints: { filename: file }, ...more });
const manifest = { id: "test.addon", version: "1.0.0", name: "Test Addon", resources: ["stream"], types: ["movie"], idPrefixes: ["tt"] };

const net = fakeNetwork();
net.extra = (url) => {
  const u = new URL(url);
  if (u.hostname === "api.real-debrid.com") {
    if (refused) return { status: 401, contentType: "application/json", body: JSON.stringify({ error: "bad_token", error_code: 8 }) };
    if (!u.pathname.endsWith("/user")) return json([]);
    const left = Math.max(0, Math.round((paidUntil - Date.now()) / 1000));
    return json({ id: 1, username: "viewer", type: left ? "premium" : "free", premium: left, expiration: new Date(paidUntil).toISOString() });
  }
  if (u.hostname !== "addon.test") return null;
  if (u.pathname.endsWith("manifest.json")) return json(manifest);
  return json({
    streams: [
      stream("[RD+] Test 4K", "The.Film.2024.2160p.WEB-DL.x265-GRP.mkv", { url: "https://addon.test/rd/1.mkv" }),
      stream("[TB+] Test 1080p", "The.Film.2024.1080p.WEB-DL.x264-GRP.mkv", { url: "https://addon.test/tb/1.mkv" }),
    ],
  });
};

const app = await open({
  width: 1920,
  height: 1080,
  route: net.route,
  settings: { tmdbKey: "k", rdKey: "RD-KEY", streamFilterLevel: "off", pickerLayout: "stremio" },
  storage: {
    "harbor.addons.seeded.v1": "1",
    "harbor.installed-addons": JSON.stringify([{ id: "test.addon", transportUrl: "https://addon.test/manifest.json", manifest }]),
  },
});
const { page } = app;
const film = { id: "tt0000101", type: "movie", name: "The Film", releaseInfo: "2024", poster: "https://pics.test/poster/101.png", background: "https://pics.test/final/101.png" };
const openPicker = async () => {
  await page.waitForFunction(() => window.harbor?.navigate);
  assert.ok(await app.show({ kind: "picker", meta: film, intent: "play" }));
};
const shot = (name) => shots && page.screenshot({ path: join(shots, `${name}.png`) });
const has = (text) => page.getByText(text, { exact: false }).first();

try {
  await openPicker();
  await has("اشتراكك في Real-Debrid انتهى يوم").waitFor({ timeout: 15_000 });
  await has("1080p.WEB-DL").waitFor({ timeout: 15_000 });
  await shot("ended");
  assert.equal(await has("2160p.WEB-DL").count(), 0, "a server of the ended subscription is still offered");
  console.log("ok   ended: the reason is shown, its servers are hidden, the others stay");

  paidUntil = Date.now() + 30 * day;
  await page.getByRole("button", { name: "تحقّق الآن" }).click();
  await has("2160p.WEB-DL").waitFor({ timeout: 15_000 });
  await shot("renewed");
  assert.equal(await has("اشتراكك في Real-Debrid انتهى").count(), 0, "the notice stays after renewing");
  console.log("ok   renewed: the notice goes, the servers are back");

  // The day after, the key is asked about again.
  refused = true;
  await page.evaluate(() => localStorage.removeItem("harbor.debrid.status.v1"));
  await page.reload();
  await openPicker();
  await has("لم يعد Real-Debrid يقبل مفتاحك").waitFor({ timeout: 15_000 });
  await has("1080p.WEB-DL").waitFor({ timeout: 15_000 });
  await shot("refused");
  await has("إضافاتك تكمل بالمفاتيح التي فيها").waitFor({ timeout: 2000 });
  assert.equal(await has("2160p.WEB-DL").count(), 1, "an addon has a key of its own: what it offers stays");
  await page.getByRole("button", { name: "فتح الإعدادات" }).waitFor({ timeout: 2000 });
  console.log("ok   refused: one notice with the way to the settings, what addons offer stays");
  assert.deepEqual(app.errors.filter((e) => e.startsWith("pageerror")), []);
} catch (e) {
  await page.screenshot({ path: join(shots ?? "/tmp", "debrid-failed.png") });
  throw e;
} finally {
  await app.close();
}
