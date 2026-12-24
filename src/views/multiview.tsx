import { ChevronDown, Info, Maximize2, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useMultiviewStore, type Layout } from "@/lib/multiview/store";
import type { EpgIndex, IptvChannel, IptvPlaylist, IptvPlaylistSource } from "@/lib/iptv/types";
import { Grid } from "./multiview/grid";
import { ChannelPicker } from "./multiview/channel-picker";
import { pushActivityHint } from "@/lib/discord/activity-hint";
import { t } from "@/lib/i18n";
import { useEscape } from "@/lib/use-escape";

/** The tiles of each layout, drawn as they are on screen: [x, y, width, height] in a 20 × 14 box. */
const LAYOUTS: { id: Layout; label: string; tiles: [number, number, number, number][] }[] = [
  { id: "1", label: "Single", tiles: [[0, 0, 20, 14]] },
  { id: "2", label: "Side by side", tiles: [[0, 0, 9, 14], [11, 0, 9, 14]] },
  { id: "3", label: "Triple", tiles: [[0, 0, 5.4, 14], [7.3, 0, 5.4, 14], [14.6, 0, 5.4, 14]] },
  { id: "2x2", label: "Quad", tiles: [[0, 0, 9, 6], [11, 0, 9, 6], [0, 8, 9, 6], [11, 8, 9, 6]] },
];

function LayoutIcon({ tiles }: { tiles: [number, number, number, number][] }) {
  return (
    <svg width="20" height="14" viewBox="0 0 20 14" fill="currentColor" aria-hidden>
      {tiles.map(([x, y, w, h]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx="1.6" />
      ))}
    </svg>
  );
}

export function MultiviewView({
  channels,
  epg,
  active,
  sources,
  playlists,
  loading,
}: {
  channels: IptvChannel[];
  epg: EpgIndex | null;
  active: boolean;
  sources: IptvPlaylistSource[];
  playlists: Map<string, IptvPlaylist>;
  loading: boolean;
}) {
  const store = useMultiviewStore();
  const [pickerSlot, setPickerSlot] = useState<number | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [bannerHidden, setBannerHidden] = useState(() => {
    try {
      return localStorage.getItem("harbor.multiview.banner-dismissed") === "1";
    } catch {
      return false;
    }
  });
  const dismissBanner = () => {
    setBannerHidden(true);
    try {
      localStorage.setItem("harbor.multiview.banner-dismissed", "1");
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("harbor:immersive", { detail: collapsed }));
  }, [collapsed]);

  useEffect(() => {
    if (!active) return;
    const n = store.slots.filter(Boolean).length;
    const label = n > 0 ? `Watching ${n} stream${n === 1 ? "" : "s"} at once` : "Setting up Multiview";
    return pushActivityHint({ details: label, state: "Multiview" });
  }, [active, store.slots]);

  useEffect(
    () => () => {
      window.dispatchEvent(new CustomEvent("harbor:immersive", { detail: false }));
    },
    [],
  );

  useEscape(active && collapsed, () => setCollapsed(false));

  useEffect(() => {
    if (active) return;
    store.reset();
  }, [active, store]);

  const closeSlot = (slot: number) => {
    store.setSlot(slot, null);
    if (store.audioFocus === slot) {
      const next = store.slots.findIndex((c, i) => i !== slot && c != null);
      store.setAudioFocus(next < 0 ? 0 : next);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={`flex shrink-0 items-center gap-2 px-gutter ${collapsed ? "py-2" : "py-4"}`}>
        {!collapsed && (
          <>
            <div className="flex h-11 items-center gap-0.5 rounded-pill border border-edge-soft bg-elevated p-1">
              {LAYOUTS.map((l) => {
                const isActive = store.layout === l.id;
                return (
                  <button
                    key={l.id}
                    onClick={() => store.setLayout(l.id)}
                    title={t(l.label)}
                    aria-pressed={isActive}
                    className={`flex h-full items-center gap-2 rounded-pill px-4 text-label font-semibold transition-colors ${
                      isActive ? "bg-ink text-canvas" : "text-ink-muted hover:bg-raised hover:text-ink"
                    }`}
                  >
                    <LayoutIcon tiles={l.tiles} />
                    {l.tiles.length}
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => store.reset()}
              disabled={store.slots.every((c) => c == null)}
              className="btn btn-quiet not-disabled:hover:text-danger!"
            >
              <Trash2 size={18} />
              {t("Clear all")}
            </button>
          </>
        )}
        <button
          onClick={() => setCollapsed((c) => !c)}
          title={collapsed ? t("Show controls") : t("Hide controls, full grid")}
          aria-label={collapsed ? t("Show controls") : t("Hide controls")}
          className={`btn btn-icon ms-auto ${collapsed ? "btn-sm" : ""}`}
        >
          {collapsed ? <ChevronDown size={18} /> : <Maximize2 size={18} />}
        </button>
      </div>

      {!collapsed && !bannerHidden && (
        <div className="mx-gutter mb-4 flex items-center gap-3 rounded-lg border border-edge-soft bg-surface py-2 pe-2 ps-4">
          <Info size={18} strokeWidth={2} className="shrink-0 text-ink-subtle" />
          <p className="flex-1 text-body text-ink-muted">
            {t("Most IPTV providers cap simultaneous streams per account (commonly 1–2). If a tile drops to \"Stream offline\" while others play, your provider may be throttling. Try closing a stream and retrying.")}
          </p>
          <button
            type="button"
            onClick={dismissBanner}
            aria-label={t("Dismiss")}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-elevated hover:text-ink"
          >
            <X size={16} strokeWidth={2.2} />
          </button>
        </div>
      )}

      <div className={`min-h-0 flex-1 px-gutter ${collapsed ? "pb-3" : "pb-6"}`}>
        <Grid
          layout={store.layout}
          slots={store.slots}
          focusIndex={store.audioFocus}
          onPick={(s) => setPickerSlot(s)}
          onClose={closeSlot}
          onFocus={(s) => store.setAudioFocus(s)}
          onMute={() => store.setAudioFocus(-1)}
        />
      </div>

      {pickerSlot != null && (
        <ChannelPicker
          slot={pickerSlot}
          channels={channels}
          epg={epg}
          sources={sources}
          playlists={playlists}
          loading={loading}
          onClose={() => setPickerSlot(null)}
          onPick={(ch) => {
            const wasEmpty = store.slots.every((c) => c == null);
            store.setSlot(pickerSlot, ch);
            if (wasEmpty) store.setAudioFocus(pickerSlot);
            setPickerSlot(null);
          }}
        />
      )}
    </div>
  );
}
