import { Lock } from "lucide-react";
import { useState, type ReactNode } from "react";
import { CatAvatar } from "@/components/icons/cat-avatar";
import { HarborMark } from "@/components/icons/harbor-mark";
import { NAV_ITEMS, applyNavCustomization } from "@/chrome/nav-items";
import { ParentalPinModal } from "@/components/parental-pin-modal";
import { useAuth } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { useParental } from "@/lib/parental";
import { useProfiles } from "@/lib/profiles";
import { useSettings } from "@/lib/settings";
import { getThemeById } from "@/lib/theme";
import { useView, type View } from "@/lib/view";

export function StremioRail() {
  const { view, setView, chromeHidden } = useView();
  const { locked, unlock, hiddenTabs } = useParental();
  const { settings } = useSettings();
  const t = useT();
  const [pendingPin, setPendingPin] = useState<View | null>(null);

  const themePreset =
    settings.theme.preset !== "custom" ? getThemeById(settings.theme.preset) : null;
  const customMark = themePreset?.logo?.mark ?? null;

  const items = applyNavCustomization(NAV_ITEMS, settings.navCustomization);
  const visible = items.filter((item) => {
    if (item.id === "kids") return false;
    if (item.view === "vod" && !settings.showPlaylistsTab) return false;
    if (item.hideKey && settings.hideContent[item.hideKey]) return false;
    if (locked && item.parentalKey && hiddenTabs[item.parentalKey]) return false;
    return true;
  });

  return (
    <>
      <aside
        aria-hidden={chromeHidden}
        className={`relative z-[60] flex w-20 shrink-0 flex-col transition-[opacity,transform] duration-[320ms] ease-[cubic-bezier(0.32,0.72,0.24,1)] ${
          chromeHidden
            ? "pointer-events-none -translate-x-2 rtl:translate-x-2 opacity-0"
            : "translate-x-0 opacity-100"
        }`}
      >
        <div
          data-tauri-drag-region
          className="flex h-[calc(var(--side-head)*1.1)] shrink-0 items-center justify-center text-ink"
        >
          {customMark ? (
            <img
              src={customMark}
              alt=""
              draggable={false}
              className="h-10 w-10 object-contain"
            />
          ) : (
            <HarborMark className="h-10 w-10" />
          )}
        </div>
        <nav className="flex flex-1 flex-col items-center gap-[min(var(--side-gap),4px)] harbor-list-fade overflow-y-auto px-2 pb-1 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {visible.map((item) => {
            const active = view === item.view;
            const gated = !!item.pinGated && locked;
            return (
              <RailTab
                key={item.id}
                {...item}
                gated={gated}
                active={active}
                onClick={() =>
                  gated ? setPendingPin(item.view) : setView(item.view)
                }
              />
            );
          })}
        </nav>
        <div className="shrink-0 px-1 pb-3 pt-1">
          {locked ? (
            <div className="flex h-16 flex-col items-center justify-center gap-1 rounded-xl text-ink-subtle">
              <Lock size={16} />
              <span className="text-micro font-semibold">
                {t("chrome.locked")}
              </span>
            </div>
          ) : (
            <RailAvatar />
          )}
        </div>
      </aside>
      {pendingPin && (
        <ParentalPinModal
          mode={{
            kind: "unlock",
            onUnlock: () => {
              const v = pendingPin;
              setPendingPin(null);
              if (v) setView(v);
            },
            onCancel: () => setPendingPin(null),
          }}
          verify={unlock}
        />
      )}
    </>
  );
}

function RailAvatar() {
  const { user } = useAuth();
  const { settings } = useSettings();
  const { activeProfile, openPicker } = useProfiles();
  const t = useT();
  const src = activeProfile?.avatar ?? settings.harborAvatar ?? user?.avatar ?? null;
  const ring = activeProfile?.color
    ? { boxShadow: `0 0 0 2px ${activeProfile.color}` }
    : undefined;
  const label =
    activeProfile?.name ?? user?.fullname ?? user?.email?.split("@")[0] ?? t("profile.fallback");
  return (
    <button
      type="button"
      onClick={() => openPicker({ kind: "list" })}
      data-no-translate
      aria-label={label}
      title={label}
      className="group flex h-16 w-full flex-col items-center justify-center gap-1 rounded-xl text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink"
    >
      <span
        className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-elevated"
        style={ring}
      >
        {src ? (
          <img
            src={src}
            alt=""
            draggable={false}
            className="h-full w-full object-cover"
          />
        ) : (
          <CatAvatar className="h-full w-full" />
        )}
      </span>
      <span className="max-w-[5rem] truncate text-micro font-semibold leading-none opacity-0 transition-opacity group-hover:opacity-100">
        {label}
      </span>
    </button>
  );
}

function RailTab({
  render,
  label,
  active,
  gated,
  onClick,
}: {
  render: (active: boolean) => ReactNode;
  label: string;
  active: boolean;
  gated: boolean;
  onClick: () => void;
}) {
  const t = useT();
  const [hovered, setHovered] = useState(false);
  const translated = t(label);
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      aria-label={gated ? t("chrome.lockedRequiresPin", { label: translated }) : translated}
      title={gated ? t("chrome.lockedShort", { label: translated }) : translated}
      className={`group flex h-[4.5rem] min-h-7 w-full flex-col [container-type:size] items-center justify-center gap-0.5 rounded-xl transition-colors duration-150 ${
        active
          ? "bg-accent-soft text-accent"
          : "text-ink-subtle hover:bg-white/[0.06] hover:text-ink"
      }`}
    >
      <span className={`relative flex h-7 w-7 items-center justify-center ${gated ? "opacity-70" : ""}`}>
        {render(hovered)}
        {gated && (
          <span className="absolute -bottom-1 -end-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-canvas text-ink-muted ring-1 ring-white/15">
            <Lock size={8} strokeWidth={2.4} />
          </span>
        )}
      </span>
      <span
        className={`text-caption font-semibold leading-none transition-opacity duration-150 [@container(max-height:40px)]:hidden ${
          active ? "opacity-100" : "opacity-0 group-hover:opacity-100"
        }`}
      >
        {translated}
      </span>
    </button>
  );
}
