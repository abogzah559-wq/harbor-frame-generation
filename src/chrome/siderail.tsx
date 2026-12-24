import { useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { HarborMark } from "@/components/icons/harbor-mark";
import { WordMark } from "@/components/word-mark";
import { ProfileBlock } from "@/chrome/siderail/profile-block";
import { CollapseToggle } from "@/chrome/sidebar/collapse-toggle";
import { RecordingPill } from "@/chrome/recording-pill";
import { TogetherButton } from "@/chrome/topbar";
import { NAV_ITEMS, applyNavCustomization, type NavItem } from "@/chrome/nav-items";
import { useSearch } from "@/lib/search-context";
import { useSettings } from "@/lib/settings";
import { useT } from "@/lib/i18n";
import { useParental } from "@/lib/parental";
import { useView, type View } from "@/lib/view";
import { ParentalPinModal } from "@/components/parental-pin-modal";
import { WindowControls } from "@/chrome/window-controls";

const PRIMARY_IDS = new Set(["home", "discover", "movies", "shows", "kids", "anime", "live", "vod"]);

export function SideRail() {
  const { view, setView, chromeHidden } = useView();
  const { settings } = useSettings();
  const { locked, unlock, hiddenTabs } = useParental();
  const { setOpen: setSearchOpen } = useSearch();
  const t = useT();
  const [pinFor, setPinFor] = useState<View | null>(null);
  const collapsed = settings.sidebarCollapsed;

  const navigate = (item: NavItem) => {
    if (item.parentalKey && locked && hiddenTabs[item.parentalKey]) {
      setPinFor(item.view);
      return;
    }
    setView(item.view);
  };

  const isVisible = (item: NavItem) =>
    item.id !== "kids" &&
    (item.view !== "vod" || settings.showPlaylistsTab) &&
    (!item.parentalKey || !locked || !hiddenTabs[item.parentalKey]);

  const items = applyNavCustomization(NAV_ITEMS, settings.navCustomization);
  const primary = items.filter((item) => PRIMARY_IDS.has(item.id) && isVisible(item));
  const secondary = items.filter(
    (item) => item.id !== "settings" && !PRIMARY_IDS.has(item.id) && isVisible(item),
  );
  const settingsItem = items.find((item) => item.id === "settings");

  return (
    <>
      <aside
        aria-hidden={chromeHidden}
        className={`relative z-[60] flex shrink-0 flex-col border-e border-edge-soft bg-canvas/40 transition-[opacity,width] duration-300 ${
          collapsed ? "w-[68px]" : "w-[200px]"
        } ${chromeHidden ? "pointer-events-none opacity-0" : "opacity-100"}`}
      >
        <div
          data-tauri-drag-region
          className={`relative flex h-(--side-head) shrink-0 items-end pb-3.5 ${
            collapsed ? "justify-center px-3" : "px-7"
          }`}
        >
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-20"
            style={{ background: "radial-gradient(120% 78% at 24% 4%, var(--color-accent-soft), transparent 66%)" }}
          />
          <button
            type="button"
            onClick={() => setView("home")}
            className="relative flex items-center gap-2 text-accent"
            aria-label={t("chrome.harborHome")}
          >
            <HarborMark className="h-[22px] w-[22px] shrink-0 drop-shadow-[0_0_10px_var(--color-accent-soft)]" />
            {!collapsed && (
              <WordMark className="text-display" />
            )}
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-[min(var(--side-gap),2px)] harbor-list-fade overflow-y-auto py-[calc(var(--side-gap)*2)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <nav className="contents">
            {primary.map((item) => (
              <RailItem key={item.id} render={item.render} label={item.label} active={view === item.view} collapsed={collapsed} onClick={() => navigate(item)} />
            ))}
          </nav>

          {secondary.length > 0 && (
            <>
              <GoldRule collapsed={collapsed} />
              <nav className="contents">
                {secondary.map((item) => (
                  <RailItem key={item.id} render={item.render} label={item.label} active={view === item.view} collapsed={collapsed} onClick={() => navigate(item)} />
                ))}
              </nav>
            </>
          )}

          {settingsItem && (
            <>
              <GoldRule collapsed={collapsed} />
              <nav className="contents">
                <RailItem key={settingsItem.id} render={settingsItem.render} label={settingsItem.label} active={view === settingsItem.view} collapsed={collapsed} onClick={() => setView(settingsItem.view)} />
              </nav>
            </>
          )}
        </div>

        <div className={`relative flex shrink-0 flex-col gap-1 py-[calc(var(--side-gap)*2+4px)] ${collapsed ? "px-2" : "px-4"}`}>
          <span
            aria-hidden
            className="absolute inset-x-0 top-0 h-px"
            style={{ background: "linear-gradient(90deg, transparent, var(--color-accent-soft), transparent)" }}
          />
          {!collapsed && <RecordingPill />}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label={t("common.search")}
            title={t("common.search")}
            className={`flex h-9 items-center gap-2.5 rounded-full text-ink-muted transition-colors hover:bg-elevated/50 hover:text-ink ${
              collapsed ? "w-9 justify-center self-center" : "px-3"
            }`}
          >
            <Search size={17} strokeWidth={1.8} />
            {!collapsed && <span className="text-label font-medium">{t("common.search")}</span>}
          </button>
          {!collapsed && view !== "live" && <TogetherButton variant="ghost" popoverPlacement="above-left" labelled />}
          <div className={`flex ${collapsed ? "justify-center" : ""}`}>
            <CollapseToggle collapsed={collapsed} />
          </div>
          {!collapsed && <ProfileBlock onOpenSettings={() => setView("settings")} />}
        </div>
      </aside>
      {!chromeHidden && (
        <div className="fixed end-gutter top-3.5 z-[58]">
          <WindowControls maximize />
        </div>
      )}
      {pinFor !== null && (
        <ParentalPinModal
          mode={{
            kind: "unlock",
            onUnlock: () => {
              const v = pinFor;
              setPinFor(null);
              if (v) setView(v);
            },
            onCancel: () => setPinFor(null),
          }}
          verify={unlock}
        />
      )}
    </>
  );
}

function RailItem({
  render,
  label,
  active,
  collapsed,
  onClick,
}: {
  render: (active: boolean) => ReactNode;
  label: string;
  active: boolean;
  collapsed: boolean;
  onClick: () => void;
}) {
  const t = useT();
  const translated = t(label);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={translated}
      title={collapsed ? translated : undefined}
      className={`group relative flex h-10 min-h-6 items-center text-subtitle tracking-tight transition-colors ${
        collapsed ? "justify-center px-2" : "ps-7 pe-3 text-start"
      } ${active ? "text-accent" : "text-ink-muted hover:text-ink"}`}
      style={{ fontFamily: "var(--font-display)" }}
    >
      <span
        aria-hidden
        className={`absolute inset-y-[min(var(--side-gap),4px)] rounded-lg transition-opacity duration-200 ${
          collapsed ? "inset-x-2" : "start-2.5 end-2"
        } ${active ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
        style={{ background: active ? "var(--color-accent-soft)" : "var(--color-elevated)" }}
      />
      {active && (
        <span
          aria-hidden
          className={`absolute top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full ${collapsed ? "start-3" : "start-4"}`}
          style={{ background: "var(--color-accent)", boxShadow: "0 0 12px 0 var(--color-accent)" }}
        />
      )}
      <span className="relative">{collapsed ? render(active) : translated}</span>
    </button>
  );
}

function GoldRule({ collapsed }: { collapsed: boolean }) {
  return (
    <div
      aria-hidden
      className={`my-[calc(var(--side-gap)*2+2px)] h-px shrink-0 ${collapsed ? "mx-3" : "mx-7"}`}
      style={{ background: "linear-gradient(90deg, transparent, var(--color-accent-soft), transparent)" }}
    />
  );
}
