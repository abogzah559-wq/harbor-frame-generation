import { Search, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BackChip, BackChrome } from "@/chrome/back-chrome";
import { HarborMark } from "@/components/icons/harbor-mark";
import { WordMark } from "@/components/word-mark";
import { TogetherPopover } from "@/components/together-modal";
import { DownloadsButton } from "@/components/downloads-popover";
import { RecordingPill } from "@/chrome/recording-pill";
import { WindowControls } from "@/chrome/window-controls";
import {
  effectiveBinding,
  eventToBinding,
  formatBindingForDisplay,
  isTypingTarget,
} from "@/lib/hotkeys";
import { useT } from "@/lib/i18n";
import { useActiveKid } from "@/lib/profiles";
import { useSearch } from "@/lib/search-context";
import { useSettings } from "@/lib/settings";
import { useTogether } from "@/lib/together/provider";
import { useSelfIdentity } from "@/lib/together/use-self-identity";
import { activeLayout } from "@/lib/theme";
import { useThemePreview } from "@/lib/theme-preview";
import { useView } from "@/lib/view";
import { useWindowFullscreen } from "@/lib/use-window-fullscreen";
import { toggleWindowFullscreen } from "@/lib/fullscreen-state";
import { close, minimize } from "@/lib/window";
import { useEscape } from "@/lib/use-escape";

const IS_TAURI = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export function Topbar({ connecting = false }: { connecting?: boolean } = {}) {
  const { chromeHidden, canGoBack, view, setView, topKind } = useView();
  const { settings } = useSettings();
  const kid = useActiveKid();
  const t = useT();
  const [closeConfirm, setCloseConfirm] = useState(false);
  const preview = useThemePreview();
  const fullscreen = useWindowFullscreen();
  if (chromeHidden && !connecting) return null;
  const layout = kid ? "sidebar" : preview ? preview.layout : activeLayout(settings.theme);
  const onLiveRoot = topKind === "live";
  const sidebarHidden = connecting || view === "settings" || onLiveRoot || topKind === "picker";
  const hideSearch = view === "addons" || connecting || topKind === "picker";
  // As wide as the list beside it, so that the bar begins where the page's text does.
  const wideList = { dracula: "lg:ps-64", nord: "lg:ps-56", forest: "lg:ps-60" }[layout as string];
  const sidebarOffset =
    layout === "stremio" ? "ps-20" : !wideList ? "ps-[60px]" : settings.sidebarCollapsed ? "ps-[78px]" : `ps-[78px] ${wideList}`;
  const dragProps = IS_TAURI && !fullscreen ? { "data-tauri-drag-region": true } : {};
  return (
    <header className={`fixed inset-x-0 top-0 ${topKind === "picker" || connecting ? "z-[130]" : "z-[55]"} ${layout === "rail" ? "h-16" : "h-20"}`}>
      <div
        {...dragProps}
        className="relative z-10 grid h-full grid-cols-[minmax(max-content,1fr)_minmax(0,auto)_minmax(max-content,1fr)] items-center gap-4 px-gutter"
      >
        <div
          {...dragProps}
          className={
            sidebarHidden
              ? "flex h-full min-w-0 items-center justify-start gap-3"
              : `flex h-full min-w-0 items-center justify-start ${sidebarOffset}`
          }
        >
          {onLiveRoot && (
            <BackChip onClick={() => setView("home")} />
          )}
          {onLiveRoot && (
            <div className="flex items-center gap-1.5 text-ink">
              <HarborMark className="h-7 w-7" />
              <span className="font-display text-heading font-semibold leading-none tracking-tight">
                {t("Live")}
              </span>
            </div>
          )}
          {!onLiveRoot && !connecting && <BackChrome />}
          {!onLiveRoot && !connecting && !canGoBack && !kid && layout === "sidebar" && !sidebarHidden && (
            <div className="harbor-on-picture pointer-events-none flex items-center gap-2 text-ink">
              <HarborMark className="h-8 w-8 shrink-0" />
              <WordMark className="text-display" />
            </div>
          )}
        </div>
        <div
          {...dragProps}
          className="w-[14rem] min-w-0 max-w-full sm:w-[19rem] lg:w-[26rem] xl:w-[32rem]"
        >
          {!hideSearch && !kid && <SearchPill />}
        </div>
        <div
          {...dragProps}
          className="flex h-full min-w-0 items-center justify-end gap-2"
        >
          <RecordingPill />
          <DownloadsButton />
          {!onLiveRoot && !kid && <TogetherButton />}
          {layout === "rail" && <WindowControls maximize />}
          {layout !== "rail" && IS_TAURI && !settings.useNativeTitleBar && (
            <div className="ms-1 flex items-center gap-1">
              <Control label={t("chrome.minimize")} onClick={minimize}>
                <svg width="18" height="18" viewBox="0 0 13 13" fill="none">
                  <path d="M3 6.5h7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </Control>
              <Control label={fullscreen ? t("chrome.restore") : t("chrome.maximize")} onClick={() => void toggleWindowFullscreen()}>
                <svg width="18" height="18" viewBox="0 0 13 13" fill="none">
                  {fullscreen ? (
                    <>
                      <rect x="2.5" y="4.5" width="6" height="6" stroke="currentColor" strokeWidth="1.4" rx="1" />
                      <path d="M5 4.5V3a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 .5.5v5a.5.5 0 0 1-.5.5H9" stroke="currentColor" strokeWidth="1.4" fill="none" />
                    </>
                  ) : (
                    <rect x="3" y="3" width="7" height="7" stroke="currentColor" strokeWidth="1.4" rx="1.2" />
                  )}
                </svg>
              </Control>
              <Control label={t("common.close")} onClick={kid ? () => setCloseConfirm(true) : close} danger>
                <svg width="18" height="18" viewBox="0 0 13 13" fill="none">
                  <path d="M3.5 3.5l6 6M9.5 3.5l-6 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </Control>
            </div>
          )}
        </div>
      </div>
      {closeConfirm && (
        <CloseConfirmKids onConfirm={close} onCancel={() => setCloseConfirm(false)} />
      )}
    </header>
  );
}

function CloseConfirmKids({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  const t = useT();
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[290] flex items-center justify-center bg-black/60 px-8 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl bg-gradient-to-b from-[#3aa6c4] via-[#1c789f] to-[#0c4a6e] p-8 text-center text-white shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7)]">
        <img
          src="/kids/doodles/lilbluewhale.png"
          alt=""
          draggable={false}
          className="pointer-events-none absolute -bottom-2 -right-2 h-20 w-auto opacity-85"
          style={{ transform: "scaleX(-1)" }}
        />
        <h2 className="relative font-display text-page font-bold">{t("Close Harbor?")}</h2>
        <p className="relative mt-2 text-subtitle font-medium text-white/85">
          {t("Ask a grown-up before you close.")}
        </p>
        <div className="relative mt-7 flex gap-4">
          <button
            onClick={onCancel}
            autoFocus
            className="h-16 flex-1 rounded-full bg-white text-heading font-extrabold text-[#0c4a6e] transition-transform hover:scale-105 active:scale-95"
          >
            {t("Stay")}
          </button>
          <button
            onClick={onConfirm}
            className="h-16 flex-1 rounded-full bg-[#e5484d] text-heading font-extrabold text-white transition-transform hover:scale-105 active:scale-95"
          >
            {t("Close")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

const TOPBAR_MAX_AVATARS = 3;

export function TogetherButton({
  variant = "chip",
  popoverPlacement = "below-right",
  connectStyle = "popover",
  labelled = false,
}: {
  variant?: "chip" | "ghost";
  popoverPlacement?: "below-right" | "above-left";
  connectStyle?: "tab" | "popover";
  /** As wide as its place, with its name beside the icon. */
  labelled?: boolean;
} = {}) {
  const { snapshot, modalOpen, openModal, closeModal, clientId } = useTogether();
  const { avatar: selfAvatar, color: selfColor } = useSelfIdentity();
  const t = useT();
  const live = snapshot.state === "joined";
  const wrapRef = useRef<HTMLDivElement>(null);

  useEscape(!!modalOpen, closeModal);
  useEffect(() => {
    if (!modalOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) closeModal();
    };
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("mousedown", onDown);
    };
  }, [modalOpen, closeModal]);

  const visible = snapshot.participants.slice(0, TOPBAR_MAX_AVATARS);
  const overflow = Math.max(0, snapshot.participants.length - TOPBAR_MAX_AVATARS);

  const above = popoverPlacement === "above-left";
  const idleSize = live
    ? variant === "ghost"
      ? "h-9 gap-2 ps-3 pe-2"
      : "h-11 gap-2.5 ps-3 pe-2"
    : labelled
      ? "h-9 w-full gap-2.5 px-3"
      : variant === "ghost"
        ? "h-9 w-9 justify-center"
        : "h-10 w-11 justify-center";
  const sizing =
    // the room under the sign keeps it where it was before the window opened
    modalOpen && !above ? (live ? "h-14 gap-2 px-3 pb-6" : "h-14 w-11 justify-center pb-6") : idleSize;
  const idleChrome = `border border-transparent ${"rounded-full"} ${
    live
      ? variant === "ghost"
        ? "text-ink hover:bg-white/12"
        : "bg-elevated/70 text-ink hover:bg-elevated"
      : variant === "ghost"
        ? "text-ink-muted hover:bg-white/12 hover:text-ink"
        : "text-ink-muted hover:bg-white/12 hover:text-ink"
  }`;
  const chrome = modalOpen
    ? `z-[51] harbor-together-surface border border-edge text-ink ${
        above ? "rounded-t-none rounded-b-lg border-t-0" : "rounded-b-none rounded-t-lg border-b-0"
      }`
    : idleChrome;

  return (
    <div ref={wrapRef} className={`relative ${modalOpen && !above ? "harbor-wt-wrap flex flex-col self-stretch justify-end" : ""}`}>
      <button
        aria-label={t("chrome.watchTogether")}
        onClick={() => (modalOpen ? closeModal() : openModal())}
        className={`harbor-together-btn relative flex items-center transition-colors duration-150 ${modalOpen && !above ? "harbor-wt-tab" : ""} ${sizing} ${chrome}`}
      >
        {live ? (
          <>
            <span className="font-mono text-caption text-ink">
              {snapshot.room}
            </span>
            <div className="flex -space-x-1.5">
              {visible.map((p) => {
                const self = p.id === clientId;
                const fallbackColor = `oklch(0.78 0.13 ${nameHue(p.name)})`;
                const avatarSrc = self ? selfAvatar : p.avatar ?? null;
                const color = self ? selfColor ?? fallbackColor : p.color ?? fallbackColor;
                if (avatarSrc) {
                  return (
                    <span
                      key={p.id}
                      title={p.name}
                      className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full ring-2 ring-elevated"
                      style={{ boxShadow: `inset 0 0 0 1.5px ${color}` }}
                    >
                      <img
                        src={avatarSrc}
                        alt=""
                        draggable={false}
                        className="h-full w-full object-cover"
                      />
                    </span>
                  );
                }
                return (
                  <span
                    key={p.id}
                    title={p.name}
                    className="flex h-6 w-6 items-center justify-center rounded-full text-micro font-semibold text-canvas ring-2 ring-elevated"
                    style={{ backgroundColor: color }}
                  >
                    {(p.name.trim()[0] || "?").toUpperCase()}
                  </span>
                );
              })}
              {overflow > 0 && (
                <span className="flex h-6 min-w-[24px] items-center justify-center rounded-full bg-canvas px-1 text-micro font-semibold text-ink-muted ring-2 ring-elevated">
                  +{overflow}
                </span>
              )}
            </div>
          </>
        ) : (
          <>
            <Users size={labelled ? 17 : 20} strokeWidth={1.9} />
            {labelled && <span className="text-label font-medium">{t("chrome.watchTogether")}</span>}
          </>
        )}
      </button>
      {modalOpen && (
        <div
          className={`harbor-wt-modal absolute z-50 ${
            above ? "bottom-[calc(100%-1px)] start-0" : "end-0 top-[calc(100%-1px)]"
          }`}
        >
          <TogetherPopover placement={popoverPlacement} connectStyle={connectStyle} />
        </div>
      )}
    </div>
  );
}

function nameHue(name: string): number {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

function SearchPill() {
  const { setOpen } = useSearch();
  const { settings } = useSettings();
  const t = useT();
  const binding = effectiveBinding("globalSearchFocus", settings.hotkeys ?? {});

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e)) return;
      if (eventToBinding(e) !== binding) return;
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [binding, setOpen]);

  return (
    <button
      type="button"
      data-tauri-drag-region="false"
      onClick={() => setOpen(true)}
      className="harbor-search-pill harbor-search-solid flex h-12 w-full items-center gap-3 rounded-full px-5 text-start transition-colors duration-200"
    >
      <Search size={19} strokeWidth={2} className="shrink-0 text-ink-muted" />
      <span className="flex-1 truncate text-field text-ink-muted">{t("search.placeholder")}</span>
      <kbd data-no-translate className="hidden shrink-0 rounded-md border border-edge-soft bg-canvas/50 px-1.5 py-0.5 font-mono text-caption font-medium text-ink-subtle sm:inline">
        {formatBindingForDisplay(binding)}
      </kbd>
    </button>
  );
}

function Control({
  label,
  onClick,
  danger = false,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      aria-label={label}
      onClick={onClick}
      className={`harbor-win-control harbor-win-solid ${danger ? "harbor-win-close" : ""} flex h-10 w-11 items-center justify-center rounded-full text-ink-muted transition-colors duration-150 ${
        danger ? "hover:bg-[#e5484d] hover:text-white" : "hover:bg-white/12 hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}
