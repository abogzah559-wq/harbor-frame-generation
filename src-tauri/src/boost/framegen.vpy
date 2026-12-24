import vapoursynth as vs
core = vs.core

try:
    core.std.LoadPlugin(r"__RIFE__")
except vs.Error as e:
    if "already loaded" not in str(e):
        raise

# The video's own frames reach the screen as they are: full size, every bit. Only
# the frames between them go through RIFE.
clip = video_in
# Output frames per source frame, chosen by the planner (src/lib/boost/planner.ts).
num, den = __NUM__, __DEN__

if num <= den:
    clip.set_output()
else:
    # mpv gives the clip a length for "unknown", and the longest step below has to
    # stay countable.
    most = (2 ** 31 - 1) * den // (2 * num)
    if clip.num_frames > most:
        clip = clip[:most]
    orig = clip.format
    if orig.bits_per_sample > 8 and clip.height > 1100:
        matrix = "2020ncl"
    elif clip.height > 576:
        matrix = "709"
    else:
        matrix = "170m"
    # mpv shows every frame with the video's own colour tags, whatever the script
    # did. The way back is therefore the exact mirror of the way in, with nothing
    # left to defaults, or new frames would differ from their neighbours. Tags are
    # taken off first, because resize believes them more than its arguments. Read
    # as full range, no value of either range falls outside of the picture.
    yuv = dict(matrix=matrix, range="full", chromaloc="left")
    way_in = {key + "_in_s": value for key, value in yuv.items()}
    way_out = {key + "_s": value for key, value in yuv.items()}
    plain = core.std.RemoveFrameProps(clip, ["_Matrix", "_Range", "_ColorRange", "_ChromaLocation"])
    # Rows RIFE works at: 0 = the video's own.
    mh = __MAXH__
    size = {}
    if mh > 0 and clip.height > mh:
        size = dict(width=int(round(clip.width * mh / clip.height / 2)) * 2, height=mh)
    rgb = core.resize.Spline36(plain, format=vs.RGBS, **size, **way_in)
    use_sc = False
    if __SC__:
        # Scene cuts from a tiny luma proxy (VapourSynth R79 has no misc.SCDetect).
        # A plain difference threshold also fires on fast pans, and every false
        # cut repeats a frame instead of interpolating it (judder in exactly the
        # fast scenes). A cut is either a lone spike in the difference (much
        # larger than the frame before and after it) or a large change in the
        # brightness histogram, which camera motion barely moves.
        try:
            luma = core.resize.Bilinear(core.std.ShufflePlanes(clip, 0, vs.GRAY), 64, 36, format=vs.GRAYS)
            nxt = luma[1:] + luma[-1]
            st = core.std.PlaneStats(luma, nxt)
            prv = st[0] + st[:-1]
            fol = st[1:] + st[-1]

            def _hist(fr):
                h = [0] * 16
                for row in memoryview(fr[0]).tolist():
                    for v in row:
                        h[min(15, max(0, int(v * 16)))] += 1
                return h

            def _mark(n, f):
                d = f[0].props["PlaneStatsDiff"]
                nb = max(f[1].props["PlaneStatsDiff"] if n > 0 else 0.0,
                         f[2].props["PlaneStatsDiff"])
                cut = d > 0.1 and d > 2.0 * nb
                if not cut and d > 0.05:
                    try:
                        a, b = _hist(f[3]), _hist(f[4])
                        cut = sum(abs(x - y) for x, y in zip(a, b)) > 0.6 * 64 * 36
                    except Exception:
                        cut = d > 0.1
                o = f[0].copy()
                o.props["_SceneChangeNext"] = 1 if cut else 0
                return o

            st = core.std.ModifyFrame(st, [st, prv, fol, luma, nxt], _mark)
            rgb = core.std.CopyFrameProps(rgb, st, props=["_SceneChangeNext"])
            use_sc = True
        except Exception:
            use_sc = False
    uhd = __UHD__ or rgb.width > 2560
    kw = dict(model=__MODEL__, factor_num=num, factor_den=den,
              gpu_thread=__THREADS__, uhd=uhd, sc=use_sc)
    if __GPU__ >= 0:
        kw["gpu_id"] = __GPU__
    # Pictures at full size are large and VapourSynth's own guess drops them too
    # early: it converted most of them twice. A few are enough, both sides of what
    # RIFE works on and the scene detection behind it.
    for held in (clip, rgb):
        core.std.SetVideoCache(held, mode=1, fixedsize=1, maxsize=5, maxhistory=5)
    # The plugin adds half a step of 8 bit to every value it makes, meant for
    # rounding. Left in, every new frame is a little brighter than the video's own.
    new = core.std.Expr(core.rife.RIFE(rgb, **kw), "x 0.5 255 / -")
    new = core.resize.Spline36(new, width=clip.width, height=clip.height, format=orig.id, **way_out)
    # The first of every `num` output frames falls on every `den`-th frame of the
    # video and is that frame. RIFE is never asked for it. (Two cycles in one,
    # because SelectEvery knows no cycle of one frame.)
    own = core.std.SelectEvery(clip, cycle=2 * den, offsets=[0] * num + [den] * num)
    both = core.std.Interleave([own[:new.num_frames], new], modify_duration=False)
    order = [0] + [2 * k + 1 for k in range(1, num)]
    core.std.SelectEvery(both, cycle=2 * num, offsets=order, modify_duration=False).set_output()
