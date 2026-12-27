import { getCurrentWindow } from "@tauri-apps/api/window";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { isLinuxDesktop, isMacDesktop, isWindowsDesktop } from "@/lib/platform";
import "@/index.css";
import { installDiagLog } from "@/lib/diag-log";
import { installFullNames } from "@/lib/full-names";
import { thmanyahEverywhere } from "@/lib/user-font";

function detectPipMode(): boolean {
  if (new URLSearchParams(window.location.search).get("pip") === "1") return true;
  try {
    const w = getCurrentWindow();
    if (w.label === "harbor-pip") return true;
  } catch {}
  return false;
}

function detectModalOverlay(): boolean {
  if (new URLSearchParams(window.location.search).get("harbor-modal") === "1") return true;
  try {
    const w = getCurrentWindow();
    if (w.label === "harbor-modal-overlay") return true;
  } catch {}
  return false;
}

function detectHdrOverlay(): boolean {
  if (new URLSearchParams(window.location.search).get("harbor-overlay") === "1") return true;
  try {
    const w = getCurrentWindow();
    if (w.label === "harbor-hdr-overlay") return true;
  } catch {}
  return false;
}

const isPip = detectPipMode();
if (!isPip) installDiagLog();
const isModal = detectModalOverlay();
const isHdrOverlay = detectHdrOverlay();
if (isModal || isHdrOverlay) {
  document.documentElement.style.background = "transparent";
  document.body.style.background = "transparent";
  document.body.style.backgroundColor = "transparent";
  const root = document.getElementById("root");
  if (root) {
    root.style.background = "transparent";
    root.style.backgroundColor = "transparent";
  }
}
if (!isPip && !isModal && !isHdrOverlay) {
  document.documentElement.dataset.os = isLinuxDesktop()
    ? "linux"
    : isMacDesktop()
      ? "macos"
      : isWindowsDesktop()
        ? "windows"
        : "web";
}
if (import.meta.env.DEV) console.log("[harbor] entry: pip =", isPip, "modal =", isModal, "hdr =", isHdrOverlay, "label =", (() => { try { return getCurrentWindow().label; } catch { return "?"; } })());
if (import.meta.env.DEV && !isPip && !isModal && !isHdrOverlay) {
  void import("./lib/streams/__fixtures__/verify").then((m) => m.logVerificationReport());
}
// Before the first render, so no text is drawn in another font first; the
// settings step in right after if the user picked one.
thmanyahEverywhere(true);
installFullNames();
// Each kind of window loads only its own code.
const kind = isHdrOverlay
  ? import("@/views/hdr-overlay-app").then((m) => m.HdrOverlayApp)
  : isModal
    ? import("@/views/modal-overlay-app").then((m) => m.ModalOverlayApp)
    : isPip
      ? import("@/views/pip").then((m) => m.PipApp)
      : import("@/App").then((m) => m.App);
void kind.then((Root) => {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <Root />
    </StrictMode>,
  );
  requestAnimationFrame(() => {
    const boot = document.getElementById("harbor-boot");
    if (!boot) return;
    boot.classList.add("gone");
    setTimeout(() => boot.remove(), 260);
  });
});

// While developing: Arabic for text that still lacks t(), named in the console.
if (import.meta.env.DEV) void import("@/lib/i18n/dom-translate").then((m) => m.keepTranslated(document.body));

if (!isPip && !isModal && !isHdrOverlay) {
  void import("@/lib/smooth-wheel").then((m) => m.installSmoothWheel());
  void import("@/lib/scroll-log").then((m) => m.installScrollLog());
}

// The main window always opens full screen (covers the taskbar).
if (!isPip && !isModal && !isHdrOverlay && isWindowsDesktop()) {
  void import("@/lib/fullscreen-state").then((m) => m.enterWindowFullscreen());
}
