import { Loader2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Meta } from "@/lib/cinemeta";
import { getCachedPlaylist } from "@/lib/iptv/store";
import type { IptvChannel, IptvPlaylistSource } from "@/lib/iptv/types";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { useEpg, useNowTick } from "@/views/live/hooks/use-epg";
import { useIptvPlaylist } from "@/views/live/hooks/use-iptv-playlist";
import { GuideView } from "@/views/live/guide/guide-view";
import { t } from "@/lib/i18n";
import { Dropdown } from "@/components/dropdown";
import { useEscape } from "@/lib/use-escape";

function synthChannelMeta(ch: IptvChannel): Meta {
  return {
    id: `iptv:${ch.id}`,
    type: "tv",
    name: ch.name,
    poster: ch.logo ?? undefined,
    logo: ch.logo ?? undefined,
    background: ch.logo ?? undefined,
    description: ch.group ? `${t("Live channel")} · ${ch.group}` : t("Live channel"),
    releaseInfo: t("Live"),
  };
}

export function GuideModal({ onClose }: { onClose: () => void }) {
  const { settings } = useSettings();
  const { openPlayer } = useView();
  const m3uSources = useMemo(
    () => settings.iptvPlaylists.filter((p) => (p.kind ?? "m3u") !== "epg"),
    [settings.iptvPlaylists],
  );
  const [sourceId, setSourceId] = useState<string | null>(() => m3uSources[0]?.id ?? null);
  const source: IptvPlaylistSource | null = useMemo(() => {
    if (!sourceId) return null;
    const found = m3uSources.find((s) => s.id === sourceId);
    return found ? { id: found.id, name: found.name, url: found.url, epgUrl: found.epgUrl } : null;
  }, [sourceId, m3uSources]);

  const { state } = useIptvPlaylist(source);
  const playlist = state.kind === "ready" ? state.playlist : getCachedPlaylist(source?.id ?? "");
  const { index: epg } = useEpg(source);
  const nowMs = useNowTick(30_000);
  const guideRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  useEscape(true, onClose);

  const onPlay = (ch: IptvChannel) => {
    openPlayer({
      meta: synthChannelMeta(ch),
      url: ch.url,
      title: ch.name,
      subtitle: ch.group ?? t("Live"),
      notWebReady: true,
    });
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[260] flex flex-col bg-canvas">
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-edge-soft px-gutter py-4">
        <div className="flex items-center gap-4">
          <h2 className="section-title">{t("TV Guide")}</h2>
          {m3uSources.length > 1 && (
            <Dropdown
              value={sourceId ?? ""}
              options={m3uSources.map((s) => ({ value: s.id, label: s.name }))}
              onChange={setSourceId}
              aria-label={t("Playlist")}
              className="w-[260px]"
            />
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("Close")}
          title={t("Close")}
          className="btn btn-icon btn-glass"
        >
          <X size={20} strokeWidth={2} />
        </button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col px-gutter pb-6 pt-5">
        {!source && (
          <EmptyMessage
            title={t("No Live TV playlists yet")}
            body={t("Add an M3U or Xtream playlist in Settings → Live TV to use the guide.")}
          />
        )}
        {source && !playlist && (
          <div className="flex flex-1 items-center justify-center text-ink-subtle">
            <Loader2 size={24} className="animate-spin" />
          </div>
        )}
        {source && playlist && playlist.channels.length === 0 && (
          <EmptyMessage title={t("No channels")} body={t("This playlist hasn't been loaded yet, or it has no channels.")} />
        )}
        {source && playlist && playlist.channels.length > 0 && (
          <GuideView
            channels={playlist.channels}
            epg={epg}
            nowMs={nowMs}
            onPlay={onPlay}
            resetKey={source.id}
            scrollerRef={guideRef}
          />
        )}
      </div>
    </div>,
    document.body,
  );
}

function EmptyMessage({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <span data-no-translate className="text-subtitle font-semibold text-ink">{title}</span>
      <p className="max-w-md text-label text-ink-muted">{body}</p>
    </div>
  );
}
