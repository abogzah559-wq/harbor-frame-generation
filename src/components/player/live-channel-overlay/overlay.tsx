import { CalendarRange, List, Loader2, X } from "lucide-react";
import { SearchField } from "@/components/search-field";
import { useEffect, useMemo, useRef, useState } from "react";
import { CategorySidebar } from "@/views/live/category-sidebar";
import { GuideView } from "@/views/live/guide/guide-view";
import {
  filterChannelsByRegion,
  promoteTopChannelsToFront,
  rowsForRegion,
} from "@/lib/iptv/top-networks";
import {
  sortChannelsByGroupRelevance,
  sortGroupsByRelevance,
} from "@/lib/iptv/group-relevance";
import { computeTvgIdCounts, epgProgramsForChannel } from "@/lib/iptv/epg-resolver";
import { FAVORITES_GROUP_KEY, useFavorites } from "@/lib/iptv/favorites";
import { getCachedPlaylist } from "@/lib/iptv/store";
import { findCurrent } from "@/lib/iptv/xmltv";
import type { EpgProgram, IptvChannel, IptvPlaylistSource } from "@/lib/iptv/types";
import { useAllPlaylists } from "@/views/live/hooks/use-all-playlists";
import { useChannelFilter } from "@/views/live/hooks/use-channel-filter";
import { useEpg, useNowTick } from "@/views/live/hooks/use-epg";
import { useIptvPlaylist } from "@/views/live/hooks/use-iptv-playlist";
import { useScrollMemory, useView } from "@/lib/view";
import { useSettings } from "@/lib/settings";
import { useT } from "@/lib/i18n";
import { CurrentChannelInfo } from "./current-channel-info";
import { InlineSourceSwitcher } from "./inline-source-switcher";
import { useEscape } from "@/lib/use-escape";

export function LiveChannelOverlay({
  source,
  sources,
  onSelectSource,
  currentChannelId,
  onSwitch,
  onClose,
  group,
  setGroup,
  query,
  setQuery,
}: {
  source: IptvPlaylistSource;
  sources: IptvPlaylistSource[];
  onSelectSource: (id: string) => void;
  currentChannelId: string | null;
  onSwitch: (channel: IptvChannel, program?: EpgProgram | null) => void;
  onClose: () => void;
  group: string | null;
  setGroup: (g: string | null) => void;
  query: string;
  setQuery: (q: string) => void;
}) {
  const t = useT();
  const { settings } = useSettings();
  const { state } = useIptvPlaylist(source);
  const { index: epg } = useEpg(source);
  const nowMs = useNowTick(30_000);
  const playlist = state.kind === "ready" ? state.playlist : getCachedPlaylist(source.id);

  const region = settings.region || "US";
  const preferredLanguages =
    settings.preferredLanguages.length > 0 ? settings.preferredLanguages : ["English"];

  const sortedChannels = useMemo(
    () => sortChannelsByGroupRelevance(playlist?.channels ?? [], region, preferredLanguages),
    [playlist?.channels, region, preferredLanguages.join(",")],
  );
  const sortedGroups = useMemo(
    () => sortGroupsByRelevance(playlist?.groups ?? [], region, preferredLanguages),
    [playlist?.groups, region, preferredLanguages.join(",")],
  );
  const topRows = useMemo(() => rowsForRegion(region), [region]);
  const regionChannels = useMemo(
    () => filterChannelsByRegion(sortedChannels, region),
    [sortedChannels, region],
  );
  const orderedChannels = useMemo(() => {
    if (group !== null) return sortedChannels;
    if (query.trim()) return sortedChannels;
    if (topRows.length === 0) return sortedChannels;
    return promoteTopChannelsToFront(sortedChannels, topRows, regionChannels);
  }, [sortedChannels, group, query, topRows, regionChannels]);
  const favorites = useFavorites();
  const inFavorites = group === FAVORITES_GROUP_KEY;

  const stubSources = useMemo(() => {
    const ids = new Set<string>();
    for (const f of favorites.items.values()) if (!f.url) ids.add(f.sourceId);
    return sources.filter((s) => ids.has(s.id));
  }, [favorites.items, sources]);

  const stubPlaylists = useAllPlaylists(stubSources, inFavorites && stubSources.length > 0);

  useEffect(() => {
    if (!inFavorites) return;
    for (const pl of stubPlaylists.values()) favorites.hydrate(pl.channels);
  }, [inFavorites, stubPlaylists, favorites]);

  const favoriteChannels = useMemo(() => {
    if (!inFavorites) return [];
    const nameById = new Map(sources.map((s) => [s.id, s.name] as const));
    const ready = [...favorites.items.values()].filter((f) => f.url);
    ready.sort((a, b) => {
      const na = nameById.get(a.sourceId) ?? a.sourceId;
      const nb = nameById.get(b.sourceId) ?? b.sourceId;
      return na.localeCompare(nb) || a.name.localeCompare(b.name);
    });
    return ready.map<IptvChannel>((f) => ({
      id: f.id,
      tvgId: f.tvgId,
      name: f.name,
      logo: f.logo,
      group: nameById.get(f.sourceId) ?? "Favorites",
      url: f.url,
      catchupSource: null,
      durationSec: null,
      attrs: {},
    }));
  }, [inFavorites, favorites.items, sources]);

  const { visible: standardVisible, counts, favoritesCount } = useChannelFilter(
    orderedChannels,
    inFavorites ? null : group,
    query,
    favorites.items,
  );

  const visible = useMemo(() => {
    if (!inFavorites) return standardVisible;
    const q = query.trim().toLowerCase();
    if (!q) return favoriteChannels;
    return favoriteChannels.filter((ch) =>
      `${ch.name} ${ch.group ?? ""}`.toLowerCase().includes(q),
    );
  }, [inFavorites, standardVisible, favoriteChannels, query]);

  const loadingFavorites =
    inFavorites && stubSources.length > 0 && favoriteChannels.length < favorites.count;

  const groupLogos = useMemo(() => {
    const m = new Map<string, string | null>();
    for (const ch of sortedChannels) {
      const g = ch.group ?? "Uncategorized";
      if (!m.has(g) && ch.logo) m.set(g, ch.logo);
    }
    return m;
  }, [sortedChannels]);

  const currentChannel = useMemo(() => {
    if (!currentChannelId) return null;
    return playlist?.channels.find((c) => c.id === currentChannelId) ?? null;
  }, [currentChannelId, playlist]);

  const tvgIdCounts = useMemo(
    () => computeTvgIdCounts(playlist?.channels ?? []),
    [playlist?.channels],
  );
  const currentProgram = useMemo(() => {
    if (!currentChannel) return null;
    const programs = epgProgramsForChannel(currentChannel, epg, tvgIdCounts);
    return findCurrent(programs, nowMs).current;
  }, [currentChannel, epg, tvgIdCounts, nowMs]);

  const defaultedGroupRef = useRef(false);
  useEffect(() => {
    if (defaultedGroupRef.current) return;
    if (!playlist) return;
    defaultedGroupRef.current = true;
    if (currentChannel?.group) setGroup(currentChannel.group);
    else if (favorites.count > 0) setGroup(FAVORITES_GROUP_KEY);
  }, [playlist, currentChannel, favorites.count, setGroup]);

  const [guideStyle, setGuideStyle] = useState<"timeline" | "list">(() => {
    try {
      return localStorage.getItem("harbor.guide.style") === "list" ? "list" : "timeline";
    } catch {
      return "timeline";
    }
  });
  const toggleGuideStyle = () => {
    setGuideStyle((s) => {
      const next = s === "timeline" ? "list" : "timeline";
      try {
        localStorage.setItem("harbor.guide.style", next);
      } catch {}
      return next;
    });
  };

  useEscape(true, onClose);

  // The list opens where it was left; for another channel than then, at that channel.
  const { recallScroll } = useView();
  const scrollRef = useRef<HTMLDivElement>(null);
  const listKey = `live-overlay:${source.id}:${currentChannelId}:${group ?? ""}:${guideStyle}`;
  useScrollMemory(listKey, scrollRef, visible.length > 0);

  return (
    // The player itself reads left to right; the guide is a page like the others.
    <div role="dialog" aria-modal="true" dir="rtl" className="pointer-events-auto absolute inset-0 z-[60] flex flex-col bg-canvas text-ink">
      <div className="flex shrink-0 items-start gap-4 px-gutter pt-6">
        <CurrentChannelInfo channel={currentChannel} current={currentProgram} now={nowMs} />
        <button type="button" onClick={onClose} aria-label={t("Close guide")} title={t("Close guide")} className="btn btn-icon btn-glass ms-auto">
          <X size={20} strokeWidth={2} />
        </button>
      </div>
      <div className="flex shrink-0 items-center gap-2.5 border-b border-edge-soft px-gutter py-4">
        <InlineSourceSwitcher
          sources={sources}
          selectedId={source.id}
          onSelect={onSelectSource}
        />
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder={
            inFavorites
              ? favorites.count === 1
                ? t("Search {n} favorite", { n: favorites.count })
                : t("Search {n} favorites", { n: favorites.count })
              : t("Search {n} channels", { n: playlist?.channels.length ?? 0 })
          }
          className="max-w-[560px] flex-1"
          autoFocus
        />
        <button
          type="button"
          onClick={toggleGuideStyle}
          title={guideStyle === "timeline" ? t("Switch to channel list (hide program guide)") : t("Switch to program guide")}
          aria-label={t("Toggle guide layout")}
          className="btn shrink-0"
        >
          {guideStyle === "timeline" ? <List size={18} strokeWidth={2} /> : <CalendarRange size={18} strokeWidth={2} />}
          {guideStyle === "timeline" ? t("List") : t("Guide")}
        </button>
      </div>
      <div className="flex min-h-0 flex-1">
        {playlist && sortedGroups.length > 0 && (
          <CategorySidebar
            groups={sortedGroups}
            active={group}
            onSelect={setGroup}
            counts={counts}
            groupLogos={groupLogos}
            favoritesCount={favoritesCount}
            sourceId={playlist?.id ?? ""}
            onPage
          />
        )}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col pb-6 pe-gutter ps-6 pt-5">
          {inFavorites && loadingFavorites && (
            <div className="mb-3 flex items-center gap-2 rounded-xl border border-edge-soft bg-elevated px-4 py-2 text-label text-ink-muted">
              <Loader2 size={16} className="animate-spin text-ink-subtle" />
              {t("Loading favorites from other providers…")}
            </div>
          )}
          {visible.length > 0 && (
            <GuideView
              key={listKey}
              openAtCurrent={!recallScroll(listKey)}
              channels={visible}
              epg={epg}
              nowMs={nowMs}
              currentChannelId={currentChannelId}
              nowAbove={currentProgram != null}
              showPrograms={guideStyle === "timeline"}
              scrollerRef={scrollRef}
              onPlay={(channel) => {
                const programs = epgProgramsForChannel(channel, epg, tvgIdCounts);
                onSwitch(channel, findCurrent(programs, nowMs).current);
              }}
              resetKey={`${source.id}|${group ?? ""}|${query}|${guideStyle}`}
            />
          )}
          {visible.length === 0 && playlist && (
            <div className="empty-note">
              {inFavorites && favorites.count === 0
                ? t("No favorites yet. Star a channel to pin it here.")
                : inFavorites && loadingFavorites
                ? t("Loading favorites…")
                : t("No channels match. Try a different category or clear the search.")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
