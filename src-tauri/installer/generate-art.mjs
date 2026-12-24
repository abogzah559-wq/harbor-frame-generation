// Draws the installer's artwork: the Harbor mark over the wordmark, white on
// black. Run it after changing the logo: node src-tauri/installer/generate-art.mjs
//
// The installer scales the picture to the screen's DPI itself (see ui.nsh), so
// it is stored once, at SCALE times its size on a 100 % screen. One grey byte
// per pixel is all white on black needs, and keeps the file small.
import { Resvg } from "@resvg/resvg-js";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const assets = join(here, "..", "..", "src", "assets");

const SCALE = 4;
const WIDTH = 160; // UI_HERO_W in ui.nsh
const HEIGHT = 128; // UI_HERO_H in ui.nsh
const MARK_WIDTH = 86;
const WORDMARK_WIDTH = 116;
const GAP = 20;

const MARK_PATHS = [
  "m 72.0781,1534.27 c 0,0 1127.5819,922.03 1526.9319,2636.89 0,0 463.95,-1274.4 17.61,-2625.15 L 72.0781,1534.27",
  "M 3975.59,2945.05 2812.18,2222.26 c -36.68,-22.79 -84.13,3.59 -84.13,46.78 v 1391.45 c 0,42.35 45.8,68.85 82.51,47.75 l 1163.41,-668.68 c 36.11,-20.75 37,-72.53 1.62,-94.51 z M 2021.85,4821.57 V 1438.84 l 2818.94,416.96 c 0,0 252.54,2501.82 -2818.94,2965.77",
  "m 615.313,4.40234 c 0,0 -364.817,308.39866 -604.4224,706.25766 -28.3125,47.012 1.4922,107.77 55.8555,115.281 L 5090.13,1520.12 c 57.31,7.92 102.66,-47.69 82.95,-102.09 C 5065.81,1122 4746.77,351.742 4222.68,0 L 615.313,4.40234",
];
const MARK_BOX = [700, 642.88];
const WORDMARK_BOX = [1557.96, 356.75];

function lockup() {
  const markHeight = (MARK_WIDTH * MARK_BOX[1]) / MARK_BOX[0];
  const wordHeight = (WORDMARK_WIDTH * WORDMARK_BOX[1]) / WORDMARK_BOX[0];
  const top = (HEIGHT - markHeight - GAP - wordHeight) / 2;
  const wordmark = readFileSync(join(assets, "harbor-wordmark.svg"), "utf8")
    .replace(/^[\s\S]*?<\/defs>/, "")
    .replace("</svg>", "")
    .replace(/class="cls-1"/g, 'fill="#fff"');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}">
    <rect width="${WIDTH}" height="${HEIGHT}" fill="#000"/>
    <g transform="translate(${(WIDTH - MARK_WIDTH) / 2} ${top}) scale(${MARK_WIDTH / MARK_BOX[0]})">
      <g transform="matrix(0.13333333,0,0,-0.13333333,0,${MARK_BOX[1]})" fill="#fff">
        ${MARK_PATHS.map((d) => `<path d="${d}"/>`).join("")}
      </g>
    </g>
    <g transform="translate(${(WIDTH - WORDMARK_WIDTH) / 2} ${top + markHeight + GAP}) scale(${WORDMARK_WIDTH / WORDMARK_BOX[0]})">
      ${wordmark}
    </g>
  </svg>`;
}

function writeGreyBmp(path, width, height, rgba) {
  const PALETTE = 256 * 4;
  const start = 54 + PALETTE;
  const row = Math.ceil(width / 4) * 4;
  const buf = Buffer.alloc(start + row * height);
  buf.write("BM", 0);
  buf.writeUInt32LE(buf.length, 2);
  buf.writeUInt32LE(start, 10);
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(width, 18);
  buf.writeInt32LE(height, 22);
  buf.writeUInt16LE(1, 26);
  buf.writeUInt16LE(8, 28);
  buf.writeUInt32LE(row * height, 34);
  buf.writeInt32LE(2835, 38);
  buf.writeInt32LE(2835, 42);
  buf.writeUInt32LE(256, 46);
  for (let i = 0; i < 256; i++) buf.writeUInt32LE(i * 0x010101, 54 + i * 4);
  for (let y = 0; y < height; y++) {
    const line = start + (height - 1 - y) * row;
    for (let x = 0; x < width; x++) buf[line + x] = rgba[(y * width + x) * 4];
  }
  writeFileSync(path, buf);
}

const image = new Resvg(lockup(), { fitTo: { mode: "width", value: WIDTH * SCALE } }).render();
writeGreyBmp(join(here, "sidebar.bmp"), image.width, image.height, image.pixels);
console.log(`sidebar.bmp ${image.width}x${image.height}`);
