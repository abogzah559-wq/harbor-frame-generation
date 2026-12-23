"""Runs Boost's real VapourSynth scripts on small clips with the real RIFE plugin.

    python tests/boost/run.py <librife.dll|.so>

The plugin needs a models/ folder beside it and any Vulkan device; a software
one (lavapipe) is enough. Checks the frame count, that the video's own frames
pass through, that new frames really differ, that a scene cut is not blended,
and that the calibration script returns speeds.
"""
import json
import pathlib
import subprocess
import sys
import tempfile
import time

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


def diff(a, b, i, j):
    return core.std.PlaneStats(a[i], b[j]).get_frame(0).props["PlaneStatsDiff"]


for num, den, fmt, maxh, size in ((2, 1, vs.YUV420P8, 0, (192, 112)), (5, 2, vs.YUV420P10, 0, (192, 112)), (10, 3, vs.YUV420P8, 112, (384, 224))):
    src = moving(*size, fmt)
    out = chain(src, NUM=num, DEN=den, MAXH=maxh)
    name = f"x{num}/{den} {src.format.name} {size[0]}x{size[1]} -> {out.width}x{out.height}"
    check(out.num_frames == src.num_frames * num // den, f"{name}: {out.num_frames} frames")
    check(out.format.id == src.format.id and out.height == (maxh or size[1]), f"{name}: format and size")
    started = time.time()
    count = sum(1 for _ in out.frames(prefetch=2, close=True))
    check(count == out.num_frames, f"{name}: every frame came out ({time.time() - started:.1f} s)")
    ref = src if not maxh else core.resize.Spline36(src, out.width, out.height)
    check(diff(out, ref, 0, 0) < 0.004 and diff(out, ref, num, den) < 0.004, f"{name}: the video's own frames pass through")
    check(diff(out, out, 1, 0) > 0.0005 and diff(out, out, 1, num) > 0.0005, f"{name}: generated frames are new")

# A cut from dark to bright between frames 3 and 4: the frame between them must repeat one side.
dark = core.std.BlankClip(width=192, height=112, format=vs.YUV420P8, length=4, color=[40, 128, 128], fpsnum=24000, fpsden=1001)
cut = chain(dark + core.std.BlankClip(dark, color=[210, 128, 128]), NUM=2, DEN=1)
luma = [core.std.PlaneStats(cut[i]).get_frame(0).props["PlaneStatsAverage"] * 255 for i in (6, 7, 8)]
check(abs(luma[1] - luma[0]) < 3 and luma[2] - luma[1] > 150, f"scene cut stays clean ({[round(x) for x in luma]})")

check(chain(dark, NUM=1, DEN=1).num_frames == 4, "nothing to generate: the video passes through")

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

sys.exit(1 if failed else 0)
