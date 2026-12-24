"""Runs Boost's real VapourSynth scripts on small clips with the real RIFE plugin.

    python tests/boost/run.py <librife.dll|.so>

The plugin needs a models/ folder beside it and any Vulkan device; a software
one (lavapipe) is enough. Checks the frame count, that the video's own frames
come out untouched and at their time, that new frames lie between them in place
and in colour, that a scene cut is not blended, and that the calibration script
returns speeds.
"""
import json
import pathlib
import random
import statistics
import subprocess
import sys
import tempfile
import time
from fractions import Fraction

import vapoursynth as vs

core = vs.core
PLUGIN = str(pathlib.Path(sys.argv[1]).resolve())
SRC = pathlib.Path(__file__).resolve().parents[2] / "src-tauri" / "src" / "boost"
failed = []


def check(ok, what):
    print(("ok   " if ok else "FAIL ") + what, flush=True)
    if not ok:
        failed.append(what)


def fill(text, **kw):
    values = {"RIFE": PLUGIN, "SC": True, "UHD": False, "MODEL": 23, "THREADS": 1, "GPU": -1, "MAXH": 0, **kw}
    for key, value in values.items():
        text = text.replace(f"__{key}__", str(value))
    return text


def chain(clip, **kw):
    code = fill((SRC / "framegen.vpy").read_text("utf-8"), **kw)
    assert "__" not in code, "placeholder left"
    exec(compile(code, "framegen.vpy", "exec"), {"video_in": clip, "container_fps": 23.976, "display_fps": 60.0})
    out = vs.get_output(0)
    return getattr(out, "clip", out)


def moving(w, h, fmt, n=8):
    """A bright box that moves 6 pixels a frame."""
    base = core.std.BlankClip(width=w, height=h, format=vs.YUV420P8, length=1, color=[60, 128, 128])
    box = core.std.BlankClip(width=48, height=48, format=vs.YUV420P8, length=1, color=[200, 110, 140])
    frames = []
    for k in range(n):
        x = 16 + 6 * k
        mid = core.std.StackHorizontal([core.std.CropAbs(base, x, 48), box, core.std.CropAbs(base, w - 48 - x, 48)])
        frames.append(core.std.StackVertical([core.std.CropAbs(base, w, 32), mid, core.std.CropAbs(base, w, h - 80)]))
    clip = core.std.AssumeFPS(core.std.Splice(frames), fpsnum=24000, fpsden=1001)
    return clip if fmt == vs.YUV420P8 else core.resize.Bicubic(clip, format=fmt)


def planes(frame):
    return [bytes(frame[p]) for p in range(3)]


def middle(frame):
    """Where the box is: the average column of the bright pixels, over its rows."""
    rows = memoryview(frame[0]).tolist()[frame.height * 9 // 28 : frame.height * 5 // 14]
    top = max(max(row) for row in rows)
    at = [x for row in rows for x, v in enumerate(row) if v > top * 0.7]
    return sum(at) / len(at)


def length(frame):
    return Fraction(frame.props["_DurationNum"], frame.props["_DurationDen"])


def averages(frame):
    return [statistics.fmean(v for row in memoryview(frame[p]).tolist() for v in row) for p in range(3)]


def texture(fmt, props, n=4, size=(192, 112)):
    """A still picture with detail in every plane, some of it brighter than white."""
    seed = core.std.BlankClip(width=48, height=28, format=vs.YUV444P8, length=1, fpsnum=24000, fpsden=1001)

    def paint(n, f):
        out, rnd = f.copy(), random.Random(3)
        for p in range(3):
            view = out[p]
            for y in range(f.height):
                for x in range(f.width):
                    grey = x < 12
                    view[y, x] = rnd.randrange(220, 252) if grey and p == 0 else 128 if grey else rnd.randrange(60, 190) if p == 0 else rnd.randrange(108, 148)
        return out

    big = core.resize.Bicubic(core.std.ModifyFrame(seed, seed, paint), *size, format=fmt)
    return core.std.SetFrameProps(big * n, **props)


# First, while this process holds nothing: every script below keeps a network in
# memory, and beside thirty of them the measurement did not end in five minutes.
with tempfile.TemporaryDirectory() as tmp:
    tmp = pathlib.Path(tmp)
    text = (SRC / "framegen.vpy").read_text("utf-8")
    for key, value in (("RIFE", PLUGIN), ("SC", True), ("UHD", False), ("MODEL", 23), ("GPU", -1)):
        text = text.replace(f"__{key}__", str(value))
    (tmp / "chain.vpy").write_text(text, "utf-8")
    code = (SRC / "calibrate.py").read_text("utf-8").replace("__CHAIN__", str(tmp / "chain.vpy")).replace("__THREADS__", "0")
    (tmp / "calibrate.py").write_text(code.replace("SCALE = 1 ", "SCALE = 0.1 "), "utf-8")
    done = subprocess.run([sys.executable, str(tmp / "calibrate.py")], capture_output=True, text=True, timeout=300)
    line = next((l for l in done.stdout.splitlines() if l.startswith("RESULT ")), None)
    check(line is not None, f"calibration: {line or done.stderr[-600:]}")
    if line:
        r = json.loads(line[7:])
        check(all(r[k] > 0 for k in ("gen720", "gen1080", "gen1080Uhd")) and r["threads"] in (2, 3, 4), "calibration returns every speed")

SMALL, HALF = (192, 112), (384, 224)
for num, den, fmt, maxh, size, n in (
    (2, 1, vs.YUV420P8, 0, SMALL, 8),
    (3, 1, vs.YUV420P10, 0, SMALL, 6),
    (5, 1, vs.YUV420P8, 0, SMALL, 4),
    (5, 2, vs.YUV420P10, 0, SMALL, 9),
    (10, 3, vs.YUV420P8, 0, SMALL, 8),
    (39, 17, vs.YUV420P8, 0, SMALL, 20),
    (2, 1, vs.YUV422P10, 0, SMALL, 4),
    (2, 1, vs.YUV420P10, 112, HALF, 6),
    (5, 2, vs.YUV420P8, 112, HALF, 6),
    (10, 3, vs.YUV420P10, 112, HALF, 8),
):
    src = moving(*size, fmt, n)
    out = chain(src, NUM=num, DEN=den, MAXH=maxh)
    name = f"x{num}/{den} {src.format.name} {size[0]}x{size[1]}" + (f", new frames made at {maxh} rows" if maxh else "")
    check(out.num_frames == n * num // den, f"{name}: {out.num_frames} frames")
    check((out.format.id, out.width, out.height) == (src.format.id, *size), f"{name}: the video's format and size")
    started = time.time()
    frames = list(out.frames(prefetch=2, close=False))
    check(len(frames) == out.num_frames, f"{name}: every frame came out ({time.time() - started:.1f} s)")
    own = [j for j in range(len(frames)) if j % num == 0]
    check(all(planes(frames[j]) == planes(src.get_frame(j // num * den)) for j in own), f"{name}: the video's own {len(own)} frames are untouched")
    check(all(length(f) == Fraction(1001, 24000) * den / num for f in frames), f"{name}: every frame is shown for the same time")
    # After the last frame of the video there is nothing to go to: it stays.
    late = [abs(middle(f) - middle(frames[0]) - 6 * j * den / num) for j, f in enumerate(frames[: len(frames) - num // den])]
    check(max(late) < 1, f"{name}: the picture moves on evenly (at most {max(late):.2f} pixels off)")

# New frames look like their neighbours: a still picture must not change at all.
for fmt, props in (
    (vs.YUV420P8, {}),
    (vs.YUV420P8, dict(_ColorRange=0)),
    (vs.YUV420P10, dict(_ColorRange=1, _ChromaLocation=2)),
    (vs.YUV420P10, dict(_ChromaLocation=1, _Matrix=9)),
):
    still = texture(fmt, props)
    for maxh in (0, 56):
        out = chain(still, NUM=2, DEN=1, MAXH=maxh)
        name = f"still {still.format.name} {props}" + (f", new frames made at {maxh} rows" if maxh else "")
        off = [abs(a - b) for a, b in zip(averages(out.get_frame(0)), averages(out.get_frame(1)))]
        far = [core.std.PlaneStats(out[0], out[1], plane=p).get_frame(0).props["PlaneStatsDiff"] * 255 for p in range(3)]
        check(max(off) < 0.004 * 2 ** still.format.bits_per_sample * 0.25, f"{name}: same brightness and colour (off by {[round(v, 2) for v in off]}, pixels by {[round(v, 2) for v in far]} of 255)")

# mpv does not know the length of a film and gives this one.
endless = core.std.BlankClip(width=64, height=64, format=vs.YUV420P8, length=(2 ** 31 - 1) // 16, fpsnum=24000, fpsden=1001)
for num, den in ((2, 1), (5, 1), (10, 1), (297, 89), (10, 3)):
    out = chain(endless, NUM=num, DEN=den)
    at = 200_000 * num // den
    check(all(out.get_frame(at + k).width == 64 for k in range(3)), f"x{num}/{den} of a film without an end")

# A cut from dark to bright between frames 3 and 4: the frame between them must repeat one side.
dark = core.std.BlankClip(width=192, height=112, format=vs.YUV420P8, length=4, color=[40, 128, 128], fpsnum=24000, fpsden=1001)
cut = chain(dark + core.std.BlankClip(dark, color=[210, 128, 128]), NUM=2, DEN=1)
luma = [core.std.PlaneStats(cut[i]).get_frame(0).props["PlaneStatsAverage"] * 255 for i in (6, 7, 8)]
check(abs(luma[1] - luma[0]) < 3 and luma[2] - luma[1] > 150, f"scene cut stays clean ({[round(x) for x in luma]})")

check(chain(dark, NUM=1, DEN=1).num_frames == 4, "nothing to generate: the video passes through")

sys.exit(1 if failed else 0)
