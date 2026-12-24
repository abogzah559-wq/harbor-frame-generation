"""How many frames per second RIFE generates on this PC.

Runs the script playback uses (framegen.vpy: colour conversion, scaling, scene
detection, RIFE and back) on a moving picture, so the result includes
everything a real video costs. Three sizes: 1080p, 720p and 1080p out of a 4K
10 bit source. Prints one line: RESULT {json}.
"""
import ctypes
import json
import random
import statistics
import time
from collections import deque

import vapoursynth as vs

core = vs.core
CHAIN = open(r"__CHAIN__", encoding="utf-8").read()
THREADS = __THREADS__  # 0 = find the fewest that reach full speed
NUM, DEN = 5, 2  # 24 -> 60: four frames out of five are generated
SCALE = 1  # tests/boost/run.py measures a smaller picture


def moving(width, height, fmt):
    """A textured picture that pans, 24 fps."""
    width, height = (int(v * SCALE) // 4 * 4 for v in (width, height))
    seed = core.std.BlankClip(width=240, height=136, format=vs.YUV420P8, length=1)

    def fill(n, f):
        out = f.copy()
        rnd = random.Random(7)
        for plane, (w, h, lo, hi) in enumerate(((240, 136, 40, 200), (120, 68, 108, 148), (120, 68, 108, 148))):
            at, stride = ctypes.cast(out.get_write_ptr(plane), ctypes.c_void_p).value, out.get_stride(plane)
            for y in range(h):
                row = bytes(lo + rnd.randrange(hi - lo) for _ in range(w))
                ctypes.memmove(at + y * stride, row, w)
        return out

    big = core.resize.Bicubic(core.std.ModifyFrame(seed, seed, fill), width + 256, height + 64, format=fmt)
    pan = [core.std.CropAbs(big, width, height, 8 * k, 2 * k) for k in range(24)]
    clip = core.std.Splice(pan)
    return core.std.AssumeFPS(core.std.Loop(clip, 100), fpsnum=24000, fpsden=1001)


class Run:
    """One size with one number of GPU threads."""

    def __init__(self, clip, max_height, threads):
        code = CHAIN
        for key, value in (("NUM", NUM), ("DEN", DEN), ("MAXH", max_height), ("THREADS", threads)):
            code = code.replace("__%s__" % key, str(value))
        self.scope = {"video_in": clip, "container_fps": 24000 / 1001, "display_fps": 240.0}
        exec(compile(code, "framegen.vpy", "exec"), self.scope)
        out = vs.get_output(0)
        self.out = getattr(out, "clip", out)
        # Not `out.frames()`: left before its end, it never lets go of the clip.
        # Enough of them at once that the card never waits for a finished one to be
        # taken: the player holds more than this.
        self.asked = 3 * (threads + 1)
        self.coming = deque(self.out.get_frame_async(n) for n in range(self.asked))
        end = time.perf_counter() + 1.5
        for i in range(2 * self.asked):
            self.next()
            if time.perf_counter() > end:
                break

    def next(self):
        self.coming.popleft().result().close()
        self.coming.append(self.out.get_frame_async(self.asked))
        self.asked += 1

    def speed(self, seconds):
        start = time.perf_counter()
        n = 0
        while True:
            self.next()
            n += 1
            took = time.perf_counter() - start
            if took >= seconds and n >= 5:
                return n / took * (1 - 1 / NUM)

    def close(self):
        """Let go of the network. One left behind stays in the card's memory beside
        the next one, and keeps Python from ending on Windows."""
        while self.coming:
            self.coming.popleft().result().close()
        self.out = None
        self.scope.clear()  # its functions hold it, and the clips made of them
        vs.clear_outputs()


def measure(clip, max_height, threads):
    run = Run(clip, max_height, threads)
    speeds = [run.speed(0.5) for _ in range(3)]
    run.close()
    return round(statistics.median(speeds), 2)


full = moving(1920, 1080, vs.YUV420P8)
threads = THREADS
if threads <= 0:
    tried = {t: measure(full, 0, t) for t in (2, 3, 4)}
    best = max(tried.values())
    threads = min(t for t, v in tried.items() if v >= best * 0.96)
    gen1080 = tried[threads]
else:
    gen1080 = measure(full, 0, threads)
result = {
    "gen1080": gen1080,
    "gen720": measure(moving(1280, 720, vs.YUV420P8), 0, threads),
    "gen1080Uhd": measure(moving(3840, 2160, vs.YUV420P10), int(1080 * SCALE) // 4 * 4, threads),
    "threads": threads,
}
print("RESULT " + json.dumps(result), flush=True)
