"""Uses the installer the way people and the updater do, on a real Windows desktop.

    python drive.py screen 1920 1080          resolution of the test machine
    python drive.py dpi 150                   scale of the test machine
    python drive.py look SETUP OUT TAG        click through every page, with pictures
    python drive.py silent SETUP OUT          /S, /S /R, /P and silent uninstall
    python drive.py upgrade OLD SETUP OUT     over a published release, /S and /P

SETUP is an installer built by render.mjs. Every command prints what it checked
and exits non-zero when something was not as it should be. Needs Pillow.
"""

import ctypes
import json
import os
import subprocess
import sys
import time
import winreg
from ctypes import wintypes as w
from pathlib import Path

from PIL import Image, ImageGrab

user32 = ctypes.WinDLL("user32", use_last_error=True)
user32.SetProcessDpiAwarenessContext.argtypes = [ctypes.c_void_p]
user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
EnumProc = ctypes.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
user32.EnumWindows.argtypes = [EnumProc, w.LPARAM]
user32.EnumChildWindows.argtypes = [w.HWND, EnumProc, w.LPARAM]
user32.SendMessageW.argtypes = [w.HWND, w.UINT, w.WPARAM, w.LPARAM]
user32.SendMessageW.restype = ctypes.c_ssize_t
user32.PostMessageW.argtypes = [w.HWND, w.UINT, w.WPARAM, w.LPARAM]
for name in ("IsWindow", "IsWindowVisible", "IsWindowEnabled", "SetForegroundWindow", "GetDpiForWindow"):
    getattr(user32, name).argtypes = [w.HWND]
user32.GetWindowTextW.argtypes = user32.GetClassNameW.argtypes = [w.HWND, w.LPWSTR, ctypes.c_int]
user32.GetWindowThreadProcessId.argtypes = [w.HWND, ctypes.POINTER(w.DWORD)]
user32.GetDlgItem.argtypes = [w.HWND, ctypes.c_int]
user32.GetDlgItem.restype = w.HWND
user32.GetWindowRect.argtypes = [w.HWND, ctypes.POINTER(w.RECT)]

LOCAL = Path(os.environ["LOCALAPPDATA"])
ROAMING = Path(os.environ["APPDATA"])
APP_DIR = LOCAL / "Harbor"
APP = "harbor.exe"
DESKTOP_LINK = Path(os.environ["USERPROFILE"]) / "Desktop" / "Harbor.lnk"
START_LINK = ROAMING / "Microsoft/Windows/Start Menu/Programs/Harbor.lnk"
UNINSTALL_KEY = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Harbor"
PRODUCT_KEY = r"Software\harbor\Harbor"
EXTENSIONS = ["mkv", "mp4", "avi", "mov", "webm", "m4v"]
PROTOCOLS = ["harbor", "stremio"]

INSTALL, UPDATE, OPTIONS, BACK = "تثبيت", "تحديث", "خيارات", "رجوع"
CLOSE_APP, RUN, CLOSE = "إغلاق هاربور والمتابعة", "تشغيل هاربور", "إغلاق"
REMOVE, CANCEL, DATA = "إزالة", "إلغاء", "حذف بياناتي وإعداداتي أيضًا"
TERMS, CHANGE, FOLDER = "شروط الاستخدام", "تغيير", "مجلد التثبيت"
DESKTOP, REMOVE_FIRST = "اختصار على سطح المكتب", "إزالة النسخة الحالية قبل التثبيت"
RUNNING_TITLE, FAILED_TITLE = "هاربور مفتوح الآن", "لم يكتمل التثبيت"
DONE_TITLE, REMOVED_TITLE = "هاربور جاهز", "تمت إزالة هاربور"
CAPTIONS = ("تثبيت هاربور", "إزالة هاربور")

failures = []


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what, flush=True)
    if not ok:
        failures.append(what)
    return ok


def wait(until, seconds=30, step=0.1):
    end = time.time() + seconds
    while time.time() < end:
        value = until()
        if value:
            return value
        time.sleep(step)
    return None


# --- windows ------------------------------------------------------------------

def text_of(h):
    buf = ctypes.create_unicode_buffer(512)
    user32.GetWindowTextW(h, buf, 512)
    return buf.value


def edit_text(h, new=None):
    """The text of an edit field in another program, which GetWindowText cannot see."""
    if new is not None:
        value = ctypes.create_unicode_buffer(new)
        user32.SendMessageW(h, 0x0C, 0, ctypes.addressof(value))
    buf = ctypes.create_unicode_buffer(512)
    user32.SendMessageW(h, 0x0D, 512, ctypes.addressof(buf))
    return buf.value


def class_of(h):
    buf = ctypes.create_unicode_buffer(128)
    user32.GetClassNameW(h, buf, 128)
    return buf.value


def rect_of(h):
    r = w.RECT()
    user32.GetWindowRect(h, ctypes.byref(r))
    return r.left, r.top, r.right, r.bottom


def windows():
    found = []
    user32.EnumWindows(EnumProc(lambda h, _: found.append(h) or True), 0)
    return [h for h in found if user32.IsWindowVisible(h)]


def children(h):
    found = []
    user32.EnumChildWindows(h, EnumProc(lambda c, _: found.append(c) or True), 0)
    return found


def installer_window():
    for h in windows():
        if class_of(h) == "#32770" and text_of(h).strip().startswith(CAPTIONS):
            if any(class_of(c) == "#32770" for c in children(h)):  # the frame of a page
                return h
    return None


def message_box():
    for h in windows():
        if class_of(h) == "#32770" and text_of(h).startswith(CAPTIONS) and not any(class_of(c) == "#32770" for c in children(h)):
            return h
    return None


def control(text, seconds=20):
    def look():
        h = installer_window()
        for c in children(h) if h else []:
            if text_of(c) == text and user32.IsWindowVisible(c):
                return c
    return wait(look, seconds)


class Stuck(Exception):
    pass


def need(ok, what):
    """A check nothing after it makes sense without."""
    if not check(ok, what):
        raise Stuck(what)


def shows(text, seconds=20):
    need(control(text, seconds) is not None, f"the window shows «{text}»")


def move_to(h):
    before = None
    while before != rect_of(h):  # the window may still be sliding open
        before = rect_of(h)
        time.sleep(0.15)
    x0, y0, x1, y1 = before
    user32.SetCursorPos((x0 + x1) // 2, (y0 + y1) // 2)
    time.sleep(0.35)


def click(text):
    h = control(text)
    need(h is not None, f"there is a «{text}» button")
    click_on(h)


def click_on(h):
    move_to(h)
    user32.mouse_event(2, 0, 0, 0, 0)
    time.sleep(0.05)
    user32.mouse_event(4, 0, 0, 0, 0)
    time.sleep(0.15)


def press(key):
    user32.keybd_event(key, 0, 0, 0)
    user32.keybd_event(key, 0, 2, 0)
    time.sleep(0.25)


def park_mouse():
    user32.SetCursorPos(2, 2)
    time.sleep(0.4)


class Camera:
    """Pictures of the installer window with a little of the desktop around it."""

    def __init__(self, out, tag):
        self.out, self.tag, self.n = Path(out), tag, 0
        self.out.mkdir(parents=True, exist_ok=True)

    def take(self, name, window=None, park=True):
        if park:
            park_mouse()
        h = window or installer_window()
        self.n += 1
        path = self.out / f"{self.tag}-{self.n:02d}-{name}.png"
        if not h:
            ImageGrab.grab().save(path)
            check(False, f"a window to photograph for {path.name}")
            return
        x0, y0, x1, y1 = rect_of(h)
        m = 24
        screen = ImageGrab.grab(all_screens=False)
        screen.crop((max(0, x0 - m), max(0, y0 - m), min(screen.width, x1 + m), min(screen.height, y1 + m))).save(path)
        print(f"      {path.name}: {x1 - x0}x{y1 - y0}, dpi {user32.GetDpiForWindow(h)}", flush=True)


# --- the system ---------------------------------------------------------------

def run(exe, *args, timeout=240):
    """Run to the end and return the exit code."""
    p = subprocess.Popen(f'"{exe}" {" ".join(args)}'.strip())
    try:
        return p.wait(timeout)
    except subprocess.TimeoutExpired:
        ImageGrab.grab().save("timeout.png")
        p.kill()
        return "timeout"


def processes():
    out = subprocess.run(["tasklist", "/fo", "csv", "/nh"], capture_output=True).stdout.decode("utf-8", "replace")
    return [line.split('","')[0].strip('"').lower() for line in out.splitlines() if line]


def app_running():
    return APP in processes()


def kill_app():
    subprocess.run(["taskkill", "/f", "/im", APP], capture_output=True)
    wait(lambda: not app_running(), 10)


def registry(path, root=winreg.HKEY_CURRENT_USER):
    try:
        key = winreg.OpenKey(root, path, 0, winreg.KEY_READ | winreg.KEY_WOW64_64KEY)
    except OSError:
        return None
    tree, i = {}, 0
    with key:
        while True:
            try:
                name, value, _ = winreg.EnumValue(key, i)
            except OSError:
                break
            tree[name or "(default)"] = value
            i += 1
        i = 0
        while True:
            try:
                name = winreg.EnumKey(key, i)
            except OSError:
                break
            tree[name + "\\"] = registry(path + "\\" + name, root)
            i += 1
    return tree


def shortcut(path):
    if not path.exists():
        return None
    script = (
        "[Console]::OutputEncoding=[Text.Encoding]::UTF8;"
        f"$s=(New-Object -ComObject WScript.Shell).CreateShortcut('{path}');"
        f"$i=(New-Object -ComObject Shell.Application).Namespace('{path.parent}').ParseName('{path.name}');"
        "$s.TargetPath; $s.Arguments; $i.ExtendedProperty('System.AppUserModel.ID')"
    )
    r = subprocess.run(["powershell", "-NoProfile", "-Command", script], capture_output=True)
    return r.stdout.decode("utf-8", "replace").split()


def snapshot():
    """Everything the installer owns on this computer, without the user's name."""
    state = {
        "files": sorted(
            f"{p.relative_to(APP_DIR).as_posix()}{'/' if p.is_dir() else f' {p.stat().st_size}'}"
            for p in APP_DIR.rglob("*") if p.name != "uninstall.exe"
        ) if APP_DIR.exists() else None,
        "uninstall": registry(UNINSTALL_KEY),
        "product": registry(PRODUCT_KEY),
        "classes": {
            k: registry("Software\\Classes\\" + k)
            for k in [f".{e}" for e in EXTENSIONS] + ["HarborVideo"] + PROTOCOLS
        },
        "desktop": shortcut(DESKTOP_LINK),
        "start menu": shortcut(START_LINK),
    }
    home = os.environ["USERPROFILE"]
    return json.loads(json.dumps(state, ensure_ascii=False).replace(json.dumps(home)[1:-1], "~"))


def save(out, name, state):
    Path(out).mkdir(parents=True, exist_ok=True)
    (Path(out) / f"{name}.json").write_text(json.dumps(state, indent=1, ensure_ascii=False, sort_keys=True), "utf-8")


def wipe():
    """Back to a computer that never had Harbor."""
    kill_app()
    while h := installer_window() or message_box():  # left by a run that got stuck
        pid = w.DWORD()
        user32.GetWindowThreadProcessId(h, ctypes.byref(pid))
        subprocess.run(["taskkill", "/f", "/t", "/pid", str(pid.value)], capture_output=True)
        time.sleep(0.5)
    if (APP_DIR / "uninstall.exe").exists():
        run(APP_DIR / "uninstall.exe", "/S", f"_?={APP_DIR}")
    subprocess.run(f'rmdir /s /q "{APP_DIR}"', shell=True, capture_output=True)
    for key in [UNINSTALL_KEY, r"Software\harbor"] + [
        "Software\\Classes\\" + k for k in [f".{e}" for e in EXTENSIONS] + ["HarborVideo"] + PROTOCOLS
    ]:
        subprocess.run(["reg", "delete", "HKCU\\" + key, "/f"], capture_output=True)
    for link in (DESKTOP_LINK, START_LINK):
        link.unlink(missing_ok=True)


def installed(state, what, desktop=True):
    files = " ".join(state["files"] or [])
    check("harbor.exe" in files and "fonts/" in files and (APP_DIR / "uninstall.exe").exists(), f"{what}: the files are there")
    check((state["uninstall"] or {}).get("InstallLocation") == '"~\\AppData\\Local\\Harbor"', f"{what}: listed in Installed apps")
    check((state["product"] or {}).get("(default)") == "~\\AppData\\Local\\Harbor", f"{what}: remembers its folder")
    check(all((state["classes"][f".{e}"] or {}).get("(default)") == "HarborVideo" for e in EXTENSIONS), f"{what}: opens video files")
    check(all(state["classes"][p] for p in PROTOCOLS), f"{what}: answers harbor:// and stremio://")
    target = ["~\\AppData\\Local\\Harbor\\harbor.exe", "app.harbor"]
    link = lambda name: [x.replace(os.environ["USERPROFILE"], "~") for x in state[name] or []]
    check(link("start menu") == target, f"{what}: Start menu shortcut {state['start menu']}")
    if desktop:
        check(link("desktop") == target, f"{what}: desktop shortcut {state['desktop']}")
    else:
        check(state["desktop"] is None, f"{what}: no desktop shortcut")


def uninstalled(what):
    """The uninstaller works from a copy of itself after the first one has ended."""
    wait(lambda: not APP_DIR.exists() and registry(UNINSTALL_KEY) is None, 30)
    time.sleep(1.5)
    removed(snapshot(), what)


def removed(state, what):
    check(state["files"] is None, f"{what}: no files left {state['files']}")
    check(state["uninstall"] is None, f"{what}: gone from Installed apps")
    check(state["desktop"] is None and state["start menu"] is None, f"{what}: no shortcuts left")
    left = [e for e in EXTENSIONS if (state["classes"][f".{e}"] or {}).get("(default)") == "HarborVideo"]
    check(state["classes"]["HarborVideo"] is None and not left, f"{what}: no file type left {left or ''}".strip())
    check(all(state["classes"][p] is None for p in PROTOCOLS), f"{what}: no protocol left")


# --- the tests ----------------------------------------------------------------

TAB, ENTER, SPACE = 0x09, 0x0D, 0x20


def start(exe, *args):
    p = subprocess.Popen(f'"{exe}" {" ".join(args)}'.strip())
    need(wait(installer_window, 60) is not None, f"{Path(exe).name} opens its window")
    time.sleep(0.7)
    h = installer_window()
    if h:
        user32.SetForegroundWindow(h)
        time.sleep(0.3)
    return p


def finish(p, code, what):
    try:
        got = p.wait(60)
    except subprocess.TimeoutExpired:
        got = "still open"
    check(got == code, f"{what} (exit code {got})")


def look(setup, out, tag):
    cam = Camera(out, tag)
    wipe()

    p = start(setup)
    cam.take("start")
    move_to(control(INSTALL))
    cam.take("start-hover", park=False)
    park_mouse()
    press(TAB)
    cam.take("start-keyboard")
    press(SPACE)
    shows(DESKTOP)
    time.sleep(0.4)
    cam.take("options")
    edit = [c for c in children(installer_window()) if class_of(c) == "Edit"][0]
    good = edit_text(edit)
    check(good == str(APP_DIR), f"the folder is {good}")
    for turn in range(8):  # reading what was picked must not depend on what lies next to it in memory
        click(CHANGE)
        box = wait(lambda: next((h for h in windows() if text_of(h) == FOLDER and class_of(h) == "#32770"), None), 20)
        if not check(box is not None, "Windows' folder window opens"):
            break
        time.sleep(1)
        if turn == 0:
            cam.take("choose-folder", window=box)
        name = [c for c in children(box) if class_of(c) == "Edit" and user32.IsWindowVisible(c)][-1]
        edit_text(name, os.environ["PUBLIC"])
        click_on(user32.GetDlgItem(box, 1))
        wait(lambda: not user32.IsWindow(box), 10)
        picked = wait(lambda: edit_text(edit) == os.environ["PUBLIC"] + "\\Harbor" and edit_text(edit), 5)
        check(bool(picked), f"a folder of its own inside the picked one: {picked}")
        edit_text(edit, good)
    edit_text(edit, "Q:\\Harbor")
    click(INSTALL)
    cam.take("bad-folder")
    check(control(INSTALL, 1) is not None, "a folder that cannot be used is refused")
    edit_text(edit, "Q:\\")
    click(INSTALL)
    check(wait(lambda: edit_text(edit) == "Q:\\Harbor", 5), f"a whole drive becomes a folder on it: {edit_text(edit)}")
    edit_text(edit, good)
    check(control("أفلامك ومسلسلاتك كلها في مكان واحد", 2) is not None, "the message goes away with the next edit")
    click(DESKTOP)
    cam.take("desktop-off")
    click(OPTIONS)
    time.sleep(0.4)
    cam.take("options-closed")
    click(INSTALL)
    park_mouse()
    cam.take("progress", park=False)
    shows(DONE_TITLE, 120)
    cam.take("done")
    installed(snapshot(), "after the window", desktop=False)
    click(CLOSE)
    finish(p, 0, "closing the last page ends the installer")

    # again, over the copy that is there now, with Harbor open
    subprocess.Popen(str(APP_DIR / APP))
    wait(app_running, 10)
    p = start(setup)
    cam.take("update")
    click(OPTIONS)
    shows(REMOVE_FIRST)
    time.sleep(0.4)
    cam.take("update-options")
    click(DESKTOP)  # was left out the first time, and stays so until asked for
    click(UPDATE)
    shows(RUNNING_TITLE)
    cam.take("running")
    press(TAB)
    press(ENTER)  # on "back"
    shows(UPDATE)
    check(app_running(), "going back leaves Harbor open")
    click(UPDATE)
    click(CLOSE_APP)
    shows(DONE_TITLE, 120)
    installed(snapshot(), "after updating")
    check(not app_running(), "the open copy was closed")
    press(ENTER)  # on "run Harbor"
    finish(p, 0, "«run Harbor» ends the installer")
    check(wait(app_running, 15), "«run Harbor» starts it")
    kill_app()

    # taking the old copy away first is a choice in the options
    p = start(setup)
    click(OPTIONS)
    click(REMOVE_FIRST)
    cam.take("remove-first")
    click(UPDATE)
    click(REMOVE)
    shows(REMOVED_TITLE, 60)
    check(not (APP_DIR / APP).exists(), "the old copy is gone before the new one comes")
    click(CLOSE)
    shows(DONE_TITLE, 120)
    installed(snapshot(), "after removing first")
    click(CLOSE)
    finish(p, 0, "removing first and installing")

    # a file that cannot be replaced: the reason stays on the page
    lock = ctypes.windll.kernel32.CreateFileW(str(APP_DIR / "mpv.exe"), 0x80000000, 1, None, 3, 0, None)
    p = start(setup)
    press(ENTER)  # on "update"
    box = wait(message_box, 60)
    if check(box is not None, "a locked file is reported"):
        time.sleep(0.4)
        cam.take("locked-file", window=box)
        click_on(user32.GetDlgItem(box, 3))  # abort
        shows(FAILED_TITLE)
        time.sleep(0.4)
        cam.take("failed")
        click(CLOSE)
        finish(p, 2, "a failed install says so")
    ctypes.windll.kernel32.CloseHandle(lock)

    # a folder with other things in it, typed by hand
    check(run(APP_DIR / "uninstall.exe", "/S") == 0, "uninstall before choosing another folder")
    wait(lambda: not APP_DIR.exists(), 30)
    p = start(setup)
    click(OPTIONS)
    edit = [c for c in children(installer_window()) if class_of(c) == "Edit"][0]
    edit_text(edit, os.environ["PUBLIC"] + "\\")
    click(INSTALL)
    shows(DONE_TITLE, 120)
    click(CLOSE)
    finish(p, 0, "installing in a folder that was typed")
    typed = Path(os.environ["PUBLIC"]) / "Harbor"
    check((typed / APP).exists(), f"Harbor has a folder of its own there: {typed}")
    check(run(typed / "uninstall.exe", "/S") == 0, "uninstall from that folder")
    wait(lambda: not typed.exists(), 30)
    check(not typed.exists() and Path(os.environ["PUBLIC"]).exists(), "only Harbor's folder is gone")
    wipe()
    check(run(setup, "/S") == 0, "/S for the uninstaller's turn")

    # the uninstaller
    uninstaller = APP_DIR / "uninstall.exe"
    start(uninstaller)
    cam.take("uninstall")
    press(ENTER)  # on "cancel", which has the keyboard
    check(wait(lambda: installer_window() is None, 15), "cancelling closes the uninstaller")
    check((APP_DIR / APP).exists(), "cancelling removes nothing")
    data = ROAMING / "app.harbor" / "test.txt"
    data.parent.mkdir(exist_ok=True)
    data.write_text("x")
    subprocess.Popen(str(APP_DIR / APP))
    wait(app_running, 10)
    start(uninstaller)
    click(REMOVE)
    shows(RUNNING_TITLE)
    cam.take("uninstall-running")
    click(BACK)
    kill_app()
    click(DATA)
    cam.take("uninstall-data")
    click(REMOVE)
    cam.take("uninstall-progress", park=False)
    shows(REMOVED_TITLE, 60)
    cam.take("uninstalled")
    check(not data.exists(), "the data is deleted when that was asked for")
    check(registry(r"Software\harbor") is None, "the settings key is deleted with the data")
    click(CLOSE)
    check(wait(lambda: installer_window() is None, 15), "the uninstaller closes")
    uninstalled("after the uninstaller")

    # the terms open in the browser; the X then leaves without installing
    p = start(setup)
    h = installer_window()
    click(TERMS)
    page = lambda: list(Path(os.environ["TEMP"]).glob("ns*.tmp/terms.html"))
    check(wait(page, 10) and "Harbor" in page()[0].read_text("utf-8"), "the terms are written out for the browser")
    time.sleep(8)
    ImageGrab.grab().save(cam.out / f"{tag}-terms.png")
    subprocess.run(["taskkill", "/f", "/im", "msedge.exe"], capture_output=True)
    user32.PostMessageW(h, 0x10, 0, 0)
    finish(p, 1, "closing the window cancels")
    check(not APP_DIR.exists(), "nothing was installed")


def silent(setup, out):
    wipe()
    check(run(setup, "/S") == 0, "/S succeeds")
    state = snapshot()
    save(out, "silent", state)
    installed(state, "/S")
    check(not app_running(), "/S alone does not open Harbor")

    # what the updater does: Harbor still open, then /S /R
    subprocess.Popen(str(APP_DIR / APP))
    wait(app_running, 10)
    check(run(setup, "/S", "/R") == 0, "/S /R over an open Harbor succeeds")
    save(out, "silent-update", snapshot())
    installed(snapshot(), "/S /R")
    check(wait(app_running, 15), "/S /R opens Harbor again")
    kill_app()

    DESKTOP_LINK.unlink()
    check(run(setup, "/S") == 0, "/S after the desktop shortcut was thrown away")
    check(snapshot()["desktop"] is None, "a shortcut that was thrown away stays away")
    check(snapshot()["start menu"] is not None, "the Start menu keeps its own")

    data = ROAMING / "app.harbor" / "test.txt"
    data.parent.mkdir(exist_ok=True)
    data.write_text("x")
    check(run(APP_DIR / "uninstall.exe", "/S") == 0, "uninstall /S succeeds")
    uninstalled("uninstall /S")
    save(out, "silent-uninstall", snapshot())
    check(data.exists(), "uninstall /S keeps the user's data")
    data.unlink()

    wipe()
    check(run(setup, "/P") == 0, "/P succeeds by itself")
    save(out, "passive", snapshot())
    installed(snapshot(), "/P")
    check(run(setup, "/P", "/R") == 0, "/P /R over it succeeds")
    save(out, "passive-update", snapshot())
    installed(snapshot(), "/P /R")
    check(wait(app_running, 15), "/P /R opens Harbor again")
    kill_app()
    check(run(APP_DIR / "uninstall.exe", "/P") == 0, "uninstall /P succeeds by itself")
    uninstalled("uninstall /P")
    save(out, "passive-uninstall", snapshot())
    wipe()

    check(run(setup, "/S", "/NS") == 0, "/S /NS succeeds")
    save(out, "silent-no-shortcuts", snapshot())
    check(snapshot()["desktop"] is None and snapshot()["start menu"] is None, "/NS makes no shortcuts")
    wipe()


def same_place(before, after, what):
    """An upgrade must leave the entries of the old installer where they were."""
    for part in ("uninstall", "product", "classes", "desktop", "start menu"):
        old, new = before[part], after[part]
        if part in ("uninstall", "product"):  # what may differ: size, version, language of the window
            own = ("EstimatedSize", "DisplayVersion", "Installer Language")
            old, new = ({k: v for k, v in x.items() if k not in own} for x in (old, new))
        if not check(old == new, f"{what}: «{part}» is as the release made it"):
            print("      was", json.dumps(old, ensure_ascii=False))
            print("      is ", json.dumps(new, ensure_ascii=False))


def upgrade(old, setup, out):
    for mode in ("/S", "/P"):
        wipe()
        check(run(old, "/S", timeout=600) == 0, f"the published release installs ({mode} next)")
        size = (APP_DIR / APP).stat().st_size
        before = snapshot()
        save(out, "release", before)
        check(run(setup, mode, timeout=600) == 0, f"{mode} over it succeeds")
        check((APP_DIR / APP).stat().st_size != size, f"{mode} replaced the program")
        state = snapshot()
        save(out, f"upgrade{mode.replace('/', '-')}", state)
        installed(state, f"upgrade {mode}")
        same_place(before, state, f"upgrade {mode}")
    check(run(APP_DIR / "uninstall.exe", "/S") == 0, "uninstall after the upgrade")
    uninstalled("uninstall after the upgrade")
    wipe()


# --- the test machine ---------------------------------------------------------

def screen(width, height):
    class DEVMODE(ctypes.Structure):
        _fields_ = [("name", w.WCHAR * 32), ("spec", w.WORD), ("driver", w.WORD), ("size", w.WORD), ("extra", w.WORD),
                    ("fields", w.DWORD), ("union", ctypes.c_byte * 16), ("color", ctypes.c_short), ("duplex", ctypes.c_short),
                    ("yres", ctypes.c_short), ("tt", ctypes.c_short), ("collate", ctypes.c_short), ("form", w.WCHAR * 32),
                    ("logpixels", w.WORD), ("bits", w.DWORD), ("width", w.DWORD), ("height", w.DWORD), ("rest", ctypes.c_byte * 40)]
    d, modes, i = DEVMODE(), set(), 0
    d.size = ctypes.sizeof(DEVMODE)
    while user32.EnumDisplaySettingsW(None, i, ctypes.byref(d)):
        modes.add((d.width, d.height))
        i += 1
    print("modes:", sorted(modes))
    d = DEVMODE()
    d.size, d.fields, d.width, d.height = ctypes.sizeof(DEVMODE), 0x180000, width, height
    r = user32.ChangeDisplaySettingsW(ctypes.byref(d), 0)
    print(f"{width}x{height}: {'ok' if r == 0 else r}")


SCALES = [100, 125, 150, 175, 200, 225, 250, 300, 350, 400, 450, 500]


def dpi(percent):
    """What the scale setting in Windows' display settings does, at once."""
    paths, modes = ctypes.c_uint32(), ctypes.c_uint32()
    user32.GetDisplayConfigBufferSizes(2, ctypes.byref(paths), ctypes.byref(modes))
    path_buf, mode_buf = ctypes.create_string_buffer(72 * paths.value), ctypes.create_string_buffer(64 * modes.value)
    user32.QueryDisplayConfig(2, ctypes.byref(paths), path_buf, ctypes.byref(modes), mode_buf, None)
    source = path_buf.raw[:12]  # adapter and id of the first screen

    class Get(ctypes.Structure):
        _fields_ = [("type", ctypes.c_int32), ("size", ctypes.c_uint32), ("source", ctypes.c_byte * 12),
                    ("low", ctypes.c_int32), ("now", ctypes.c_int32), ("high", ctypes.c_int32)]

    class Set(ctypes.Structure):
        _fields_ = Get._fields_[:3] + [("scale", ctypes.c_int32)]

    g = Get(-3, ctypes.sizeof(Get))
    ctypes.memmove(g.source, source, 12)
    r = user32.DisplayConfigGetDeviceInfo(ctypes.byref(g))
    recommended = -g.low
    print(f"scales up to {SCALES[recommended + g.high]} %, now {SCALES[recommended + g.now]} % ({r})")
    if not check(SCALES[recommended + g.high] >= percent, f"this screen can be set to {percent} %"):
        return
    s = Set(-4, ctypes.sizeof(Set))
    ctypes.memmove(s.source, source, 12)
    s.scale = SCALES.index(percent) - recommended
    r = user32.DisplayConfigSetDeviceInfo(ctypes.byref(s))
    time.sleep(3)
    now = user32.GetDpiForSystem(), ctypes.windll.shcore.GetScaleFactorForDevice(0)
    check(r == 0, f"the screen is at {percent} % (result {r}, {now})")


COMMANDS = {
    "look": look,
    "silent": silent,
    "upgrade": upgrade,
    "screen": lambda a, b: screen(int(a), int(b)),
    "dpi": lambda a: dpi(int(a)),
}

if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        COMMANDS[sys.argv[1]](*sys.argv[2:])
    except Stuck:
        ImageGrab.grab().save("stuck.png")
    if failures:
        print(f"\n{len(failures)} failed:")
        for f in failures:
            print("  " + f)
        sys.exit(1)
    print("\nall good")
