/**
 * The app draws its interface a tenth larger than the page says: what is measured in the
 * page is not where a picture of the window has it, and may not be where the mouse goes.
 */
import fs from "node:fs";

/** A picture of all of the window. Playwright's ends where the page's own pixels do. */
export async function shoot(page, file, format = "jpeg") {
  const cdp = await page.context().newCDPSession(page);
  const { data } = await cdp.send("Page.captureScreenshot", { format, ...(format === "jpeg" && { quality: 82 }) });
  await cdp.detach();
  fs.writeFileSync(file, Buffer.from(data, "base64"));
}

/** How far the mouse goes for one pixel of the page. */
export async function mouseScale(page) {
  await page.evaluate(() => addEventListener("pointermove", (e) => (window.__mouseAt = e.clientX), { capture: true, once: true }));
  await page.mouse.move(400, 300);
  await page.waitForTimeout(200);
  return 400 / (await page.evaluate(() => window.__mouseAt || 400));
}
