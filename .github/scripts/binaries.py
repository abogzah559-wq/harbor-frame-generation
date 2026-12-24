"""The programs Harbor ships with: mpv, ffmpeg, yt-dlp and the frame generation
plugin (.github/workflows/rife-plugin.yml), each at a fixed version.

  python .github/scripts/binaries.py            put them in src-tauri/binaries
  python .github/scripts/binaries.py --update   move binaries.json to the newest versions

Every file is checked against its SHA-256 in binaries.json. Two of the projects
delete their old builds; a file that is gone there is taken from our own latest
installer, which holds the same one.
"""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).parent
PINS = HERE / "binaries.json"
OUT = Path("src-tauri/binaries")
TARGET = "x86_64-pc-windows-msvc"
CONF = Path("src-tauri/tauri.windows.conf.json")
OURS = os.environ.get("GITHUB_REPOSITORY", "abogzah559-wq/harbor-frame-generation")
# name -> repository, asset pattern, the programs in it (with their DLLs)
TOOLS = {
    "mpv": ("shinchiro/mpv-winbuild-cmake", "mpv-x86_64-2*.7z", ["mpv.exe"]),
    "ffmpeg": ("BtbN/FFmpeg-Builds", "ffmpeg-N-*-win64-gpl-shared.zip", ["ffmpeg.exe", "ffprobe.exe"]),
    "yt-dlp": ("yt-dlp/yt-dlp", "yt-dlp.exe", ["yt-dlp.exe"]),
    "rife": (OURS, "rife-plugin.zip", ["librife.dll"]),
}
# What does not go next to harbor.exe but in a folder of its own there.
FOLDER = {"rife": "boost"}

sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()
gh = lambda *a: subprocess.run(["gh", *a], check=True, capture_output=True, text=True).stdout


def unpack(archive: Path, into: Path):
    subprocess.run(["7z", "x", "-y", str(archive), f"-o{into}"], check=True, stdout=subprocess.DEVNULL)


def files_of(tool: str, tag: str, asset: str, tmp: Path) -> dict[str, Path]:
    """The programs of a release and the DLLs next to them."""
    repo, _, programs = TOOLS[tool]
    gh("release", "download", tag, "-R", repo, "-p", asset, "-D", str(tmp / tool))
    got = tmp / tool / asset
    if got.suffix == ".exe":
        return {got.name: got}
    unpack(got, tmp / tool / "x")
    home = next((tmp / tool / "x").rglob(programs[0])).parent
    return {p: home / p for p in programs} | {d.name: d for d in sorted([*home.glob("*.dll"), *home.glob("LICENSE-*")])}


def newest(tool: str) -> tuple[str, str]:
    from fnmatch import fnmatch

    repo, pattern, _ = TOOLS[tool]
    # BtbN keeps the last build of each month for two years; the others are
    # simply the newest release.
    releases = json.loads(gh("api", f"repos/{repo}/releases?per_page=60"))
    if tool == "ffmpeg":
        dated = [r for r in releases if r["tag_name"].startswith("autobuild-")]
        months: dict[str, dict] = {}
        for r in sorted(dated, key=lambda r: r["tag_name"]):
            months[r["tag_name"][:17]] = r
        full = sorted(months)[:-1] or sorted(months)
        releases = [months[full[-1]]]
    for r in releases:
        names = sorted(a["name"] for a in r["assets"] if fnmatch(a["name"], pattern))
        if names:
            return r["tag_name"], names[-1]
    old = json.loads(PINS.read_text()).get(tool)
    if repo == OURS and old:  # further back than one page
        return old["tag"], old["asset"]
    raise SystemExit(f"{tool}: no release has {pattern}")


def update():
    pins = {}
    with tempfile.TemporaryDirectory() as t:
        for tool in TOOLS:
            tag, asset = newest(tool)
            files = files_of(tool, tag, asset, Path(t))
            pins[tool] = {"tag": tag, "asset": asset, "files": {n: sha(p) for n, p in files.items()}}
    PINS.write_text(json.dumps(pins, indent=2) + "\n", newline="\n")
    print(PINS.read_text())


def fetch():
    pins = json.loads(PINS.read_text())
    ours: Path | None = None
    resources = json.loads(CONF.read_text())
    bundled = resources["bundle"]["resources"]
    with tempfile.TemporaryDirectory() as t:
        tmp = Path(t)
        for tool, pin in pins.items():
            try:
                files = files_of(tool, pin["tag"], pin["asset"], tmp)
            except subprocess.CalledProcessError as e:
                print(f"{tool} {pin['tag']} is gone ({e.stderr.strip()[:120]}): taking it from our latest installer")
                if ours is None:
                    gh("release", "download", "-R", OURS, "-p", "*.exe", "-O", str(tmp / "ours.exe"))
                    unpack(tmp / "ours.exe", tmp / "ours")
                    ours = tmp / "ours"
                files = {n: next(ours.rglob(n), Path("missing")) for n in pin["files"]}
            deps = OUT / f"{tool}-deps"
            deps.mkdir(parents=True, exist_ok=True)
            for name, want in pin["files"].items():
                got = files.get(name)
                if got is None or not got.exists() or sha(got) != want:
                    raise SystemExit(f"{tool}: {name} is not the file named in binaries.json")
                if name.endswith(".exe"):
                    shutil.copy2(got, OUT / f"{name[:-4]}-{TARGET}.exe")
                else:
                    shutil.copy2(got, deps / name)
                    to = f"{FOLDER[tool]}/{name}" if tool in FOLDER else name
                    if to not in bundled.values():
                        bundled[f"binaries/{tool}-deps/{name}"] = to
            print(f"{tool} {pin['tag']}: {len(pin['files'])} files checked")
    CONF.write_text(json.dumps(resources, indent=2) + "\n")


if __name__ == "__main__":
    update() if "--update" in sys.argv else fetch()
