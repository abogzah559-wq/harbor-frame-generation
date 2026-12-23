"""Packs the Thmanyah font files, unchanged, into the one file Harbor reads.

    python pack-thmanyah.py <output file> <font files...>

The font's licence allows it inside a packaged program and forbids passing the
font files on, so they are neither in this repository nor loose in the program
folder. Later builds take the packed file out of the last installer.

Layout, little endian: "HFP1", count (1 byte), then for each font its weight
(2 bytes), its size and its packed size (4 bytes each), then the zlib streams.
"""
import struct
import sys
import zlib


def weight(font: bytes) -> int:
    for i in range(struct.unpack_from(">H", font, 4)[0]):
        tag, _, offset, _ = struct.unpack_from(">4sLLL", font, 12 + i * 16)
        if tag == b"OS/2":
            return struct.unpack_from(">H", font, offset + 4)[0]
    raise SystemExit("not a font: no OS/2 table")


out, *files = sys.argv[1:]
fonts = sorted((weight(d), d) for d in (open(f, "rb").read() for f in files))
if [w for w, _ in fonts] != [300, 400, 500, 700, 900]:
    raise SystemExit(f"expected the five weights, got {[w for w, _ in fonts]}")
packed = [zlib.compress(d, 9) for _, d in fonts]
with open(out, "wb") as f:
    f.write(b"HFP1" + bytes([len(fonts)]))
    for (w, d), p in zip(fonts, packed):
        f.write(struct.pack("<HII", w, len(d), len(p)))
    f.writelines(packed)
