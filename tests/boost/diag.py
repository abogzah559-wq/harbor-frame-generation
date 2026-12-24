import os, pathlib, subprocess, sys, tempfile
PLUGIN = str(pathlib.Path(sys.argv[1]).resolve()); variant = sys.argv[2]
SRC = pathlib.Path("src-tauri/src/boost")
text = (pathlib.Path("tests/boost/old.vpy") if variant == "old" else SRC / "framegen.vpy").read_text("utf-8")
for key, value in (("RIFE", PLUGIN), ("SC", variant != "nosc"), ("UHD", False), ("MODEL", 23), ("GPU", -1)):
    text = text.replace(f"__{key}__", str(value))
if variant == "nocache":
    text = text.replace("        core.std.SetVideoCache(", "        None and core.std.SetVideoCache(")
    assert "None and" in text
if variant == "bigcache":
    text = text.replace("maxsize=5, maxhistory=5", "maxsize=20, maxhistory=20")
tmp = pathlib.Path(tempfile.mkdtemp())
(tmp / "chain.vpy").write_text(text, "utf-8")
code = (SRC / "calibrate.py").read_text("utf-8").replace("__CHAIN__", str(tmp / "chain.vpy")).replace("__THREADS__", "0")
code = code.replace("SCALE = 1 ", "SCALE = 0.1 ")
code = code.replace("    run = Run(clip, max_height, threads)\n", "    print('measure', clip.width, max_height, threads, time.perf_counter(), flush=True)\n    run = Run(clip, max_height, threads)\n    print('ready', time.perf_counter(), flush=True)\n")
code = code.replace("    run.close()\n", "    print(speeds, time.perf_counter(), flush=True)\n    run.close()\n    print('closed', time.perf_counter(), flush=True)\n")
code = "import faulthandler\nfaulthandler.dump_traceback_later(60, exit=True)\n" + code + "\nprint('end', core.core_version if hasattr(core, 'core_version') else '', flush=True)\n"
(tmp / "calibrate.py").write_text(code, "utf-8")
for i in range(3):
    try:
        r = subprocess.run([sys.executable, str(tmp / "calibrate.py")], capture_output=True, text=True, timeout=120)
        print(f"--- {variant} {i} exit {r.returncode}\n{r.stdout}\n{r.stderr[-1500:]}", flush=True)
    except subprocess.TimeoutExpired as e:
        print(f"--- {variant} {i} TIMEOUT\n{e.stdout}\n{(e.stderr or b'')[-1500:]}", flush=True)
