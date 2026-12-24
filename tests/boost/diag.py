import os, pathlib, subprocess, sys, tempfile
PLUGIN = str(pathlib.Path(sys.argv[1]).resolve()); variant = sys.argv[2]
SRC = pathlib.Path("src-tauri/src/boost")
text = (pathlib.Path("tests/boost/old.vpy") if variant.startswith("old") else SRC / "framegen.vpy").read_text("utf-8")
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
code = "import faulthandler\nfaulthandler.dump_traceback_later(330)\n" + code + "\nprint('end', core.core_version if hasattr(core, 'core_version') else '', flush=True)\n"
(tmp / "calibrate.py").write_text(code, "utf-8")
if variant.endswith("quit"):
    code = (tmp / "calibrate.py").read_text("utf-8")
    (tmp / "calibrate.py").write_text(code + "\nimport ctypes\nctypes.windll.kernel32.TerminateProcess(ctypes.c_void_p(-1), 0)\n", "utf-8")
import time
for i in range(2):
    t = time.time()
    p = subprocess.Popen([sys.executable, str(tmp / "calibrate.py")], stdout=subprocess.PIPE, stderr=open(tmp / "err", "w"), text=True)
    print(f"--- {variant} {i}", flush=True)
    for line in p.stdout:
        print(f"{time.time() - t:6.1f} {line}", end="", flush=True)
    print(f"{time.time() - t:6.1f} stdout closed", flush=True)
    try:
        p.wait(60)
        print(f"{time.time() - t:6.1f} exit {p.returncode}", flush=True)
    except subprocess.TimeoutExpired:
        print("NO EXIT", flush=True)
        p.kill()
    print((tmp / "err").read_text()[-900:], flush=True)
