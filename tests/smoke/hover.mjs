/**
 * What is on the screen while the mouse comes to a card: every frame the webview hands to
 * the screen, not one that is drawn for a screenshot. A card that has no layer of its own
 * until then gets one in that moment, and none of these frames may be without its picture.
 */
import { decode } from "../ui/pixels.mjs";
import { mouseScale } from "./window.mjs";

const light = (img, at, wide) => {
  // The frame is as wide as the screen shows it, the box as the page has it.
  const by = img.width / wide;
  const box = { x: at.x * by, y: at.y * by, width: at.width * by, height: at.height * by };
  let sum = 0;
  let n = 0;
  for (let y = Math.ceil(box.y) + 4; y < box.y + box.height - 4; y += 4)
    for (let x = Math.ceil(box.x) + 4; x < box.x + box.width - 4; x += 4) {
      const [r, g, b] = img.at(x, y);
      sum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
      n++;
    }
  return sum / n;
};

/** The darkest frame of the card, as a part of how it is at rest, and how many there were.
 *  `pictures`: how many it has, for a card without any is never without them. */
export async function hoverCard(page, card) {
  await page.mouse.move(4, 4);
  await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(1200);
  const pictures = await card.evaluate((el) => [...el.querySelectorAll("img")].filter((i) => i.complete && i.naturalWidth > 50).length);
  const box = await card.boundingBox();
  const wide = await page.evaluate(() => innerWidth);
  const by = await mouseScale(page);
  await page.mouse.move(4, 4);
  await page.waitForTimeout(400);
  const cdp = await page.context().newCDPSession(page);
  const shots = [];
  cdp.on("Page.screencastFrame", ({ data, sessionId }) => {
    shots.push(data);
    void cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "png", everyNthFrame: 1 });
  await page.waitForTimeout(300);
  const before = shots.length;
  await page.mouse.move((box.x + box.width / 2) * by, (box.y + box.height * 0.45) * by);
  await page.waitForTimeout(900);
  const on = await card.evaluate((el) => (el.closest(".group") ?? el).matches(":hover"));
  await page.mouse.move(4, 4);
  await page.waitForTimeout(500);
  await cdp.send("Page.stopScreencast");
  await cdp.detach();
  const all = shots.map((s) => light(decode(Buffer.from(s, "base64")), box, wide));
  const rest = all[Math.max(0, before - 1)];
  return { on, pictures, frames: all.length - before, darkest: Number((Math.min(...all.slice(before)) / rest).toFixed(3)) };
}
