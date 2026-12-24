import { useCallback, useMemo } from "react";
import { save as saveDialog } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { buildCatchupUrl } from "@/lib/iptv/catchup";
import { headersFromChannel } from "@/lib/iptv/channel-headers";
import { recordChannelPlay } from "@/lib/iptv/channel-stats";
import { buildM3u, suggestExportFilename } from "@/lib/iptv/export";
import { computeTvgIdCounts, epgProgramsForChannel } from "@/lib/iptv/epg-resolver";
import { findCurrent } from "@/lib/iptv/xmltv";
import type { EpgIndex, EpgProgram, IptvChannel, IptvPlaylist } from "@/lib/iptv/types";
import type { Meta } from "@/lib/cinemeta";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { t } from "@/lib/i18n";

export function synthChannelMeta(ch: IptvChannel): Meta {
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

export function useLiveActions(params: {
  epg: EpgIndex | null;
  activeId: string | null;
  playlist: IptvPlaylist | null;
}) {
  const { epg, activeId, playlist } = params;
  const { openPlayer } = useView();
  const { settings } = useSettings();
  const tvgIdCounts = useMemo(() => computeTvgIdCounts(playlist?.channels ?? []), [playlist?.channels]);

  const handlePlay = useCallback(
    (ch: IptvChannel) => {
      recordChannelPlay(ch);
      const { current } = findCurrent(epgProgramsForChannel(ch, epg, tvgIdCounts), Date.now());
      openPlayer({
        meta: synthChannelMeta(ch),
        url: ch.url,
        title: ch.name,
        subtitle: ch.group ?? t("Live"),
        notWebReady: true,
        isLive: true,
        headers: headersFromChannel(ch),
        liveProgram: current?.title,
        liveProgramEnds: current?.endMs,
      });
    },
    [openPlayer, epg, tvgIdCounts],
  );

  const handlePlayCatchup = useCallback(
    (ch: IptvChannel, program: EpgProgram) => {
      const url = buildCatchupUrl(ch, program.startMs, program.endMs);
      if (!url) {
        handlePlay(ch);
        return;
      }
      openPlayer({
        meta: synthChannelMeta(ch),
        url,
        title: program.title || ch.name,
        subtitle: `${ch.name} · ${t("Catch-up")}`,
        notWebReady: true,
        isLive: true,
        headers: headersFromChannel(ch),
        liveProgram: program.title || undefined,
      });
    },
    [openPlayer, handlePlay],
  );

  const exportPlaylist = useCallback(
    async (id: string) => {
      if (id !== activeId || !playlist) return;
      const source = settings.iptvPlaylists.find((s) => s.id === id);
      const filename = suggestExportFilename(source?.name ?? "playlist");
      try {
        const target = await saveDialog({
          defaultPath: filename,
          filters: [{ name: t("M3U playlist"), extensions: ["m3u", "m3u8"] }],
        });
        if (!target) return;
        await writeTextFile(target, buildM3u(playlist.channels, playlist.epgUrl));
      } catch (e) {
        console.warn("[live] export playlist failed", e);
      }
    },
    [activeId, playlist, settings.iptvPlaylists],
  );

  return { handlePlay, handlePlayCatchup, exportPlaylist };
}
