import { inflateSync } from "node:zlib";

/** Pixels of a PNG screenshot: { width, height, at(x, y) → [r, g, b] }. */
export function decode(file) {
  const width = file.readUInt32BE(16);
  const height = file.readUInt32BE(20);
  const bytes = file[25] === 6 ? 4 : 3;
  const parts = [];
  for (let i = 8; i < file.length; ) {
    const size = file.readUInt32BE(i);
    if (file.toString("latin1", i + 4, i + 8) === "IDAT") parts.push(file.subarray(i + 8, i + 8 + size));
    i += size + 12;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const line = width * bytes;
  const out = Buffer.alloc(line * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (line + 1)];
    for (let x = 0; x < line; x++) {
      const a = x >= bytes ? out[y * line + x - bytes] : 0;
      const b = y ? out[(y - 1) * line + x] : 0;
      const c = x >= bytes && y ? out[(y - 1) * line + x - bytes] : 0;
      const p = a + b - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      const guess = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
      out[y * line + x] = raw[y * (line + 1) + 1 + x] + guess;
    }
  }
  return { width, height, at: (x, y) => [...out.subarray((y * width + x) * bytes, (y * width + x) * bytes + 3)] };
}
