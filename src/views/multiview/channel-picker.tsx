import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Link2, Loader2, Search, Star, Tv, X } from "lucide-react";
import { useFavorites } from "@/lib/iptv/favorites";
import { computeTvgIdCounts, epgProgramsForChannel } from "@/lib/iptv/epg-resolver";
import { findCurrent } from "@/lib/iptv/xmltv";
import type { EpgIndex, IptvChannel, IptvPlaylist, IptvPlaylistSource } from "@/lib/iptv/types";
import type { SlotChannel } from "@/lib/multiview/store";
import { ChannelCard } from "@/views/live/channel-card";
import { formatNumber, t } from "@/lib/i18n";
import { useEscape } from "@/lib/use-escape";
import { FitText } from "@/components/fit-text";

const ALL = "__ALL__";
const FAVS = "__FAVS__";
const ALL_PLAYLISTS = "__ALL_PLAYLISTS__";
const RENDER_CAP = 240;

export function ChannelPicker({
  slot,
  channels,
  epg,
  sources,
  playlists,
  loading,
  onPick,
  onClose,
}: {
  slot: number;
  channels: IptvChannel[];
  epg: EpgIndex | null;
  sources: IptvPlaylistSource[];
  playlists: Map<string, IptvPlaylist>;
  loading: boolean;
  onPick: (ch: SlotChannel) => void;
  onClose: () => void;
}) {
  const favorites = useFavorites();
  const [q, setQ] = useState("");
  const [groupKey, setGroupKey] = useState<string>(ALL);
  const [playlistId, setPlaylistId] = useState<string>(ALL_PLAYLISTS);
  const [manual, setManual] = useState("");
  const now = Date.now();

  const scopedChannels = useMemo<IptvChannel[]>(() => {
    if (playlistId === ALL_PLAYLISTS) return channels;
    const pl = playlists.get(playlistId);
    return pl?.channels ?? [];
  }, [playlistId, channels, playlists]);

  const tvgIdCounts = useMemo(() => computeTvgIdCounts(scopedChannels), [scopedChannels]);

  useEscape(true, onClose);

  const groups = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const c of scopedChannels) {
      const g = c.group;
      if (g && !seen.has(g)) {
        seen.add(g);
        out.push(g);
      }
    }
    return out;
  }, [scopedChannels]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return scopedChannels.filter((c) => {
      if (groupKey === FAVS && !favorites.has(c.id)) return false;
      if (groupKey !== ALL && groupKey !== FAVS && c.group !== groupKey) return false;
      if (s && !c.name.toLowerCase().includes(s) && !(c.group ?? "").toLowerCase().includes(s))
        return false;
      return true;
    });
  }, [scopedChannels, q, groupKey, favorites]);

  const shown = filtered.slice(0, RENDER_CAP);

  const submitManual = () => {
    const v = manual.trim();
    if (!/^https?:\/\//i.test(v)) return;
    onPick({ name: t("Custom stream"), url: v });
  };

  const showLoading = loading && scopedChannels.length === 0;

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[300] flex animate-[mvpicker-in_180ms_ease-out] flex-col bg-canvas">
      <style>{MVPICKER_KEYFRAMES}</style>
      <header className="flex shrink-0 items-center gap-3 border-b border-edge-soft px-gutter py-4">
        <h2 className="section-title me-3">{t("Add to tile {n}", { n: slot + 1 })}</h2>
        {sources.length > 1 && (
          <PlaylistDropdown
            sources={sources}
            playlists={playlists}
            value={playlistId}
            onChange={setPlaylistId}
          />
        )}
        <div className="field flex min-w-[260px] max-w-[560px] flex-1 items-center gap-3 rounded-pill!">
          <Search size={18} strokeWidth={2} className="shrink-0 text-ink-subtle" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={
              showLoading
                ? t("Loading channels…")
                : t("Search {n} channels", { n: formatNumber(scopedChannels.length) })
            }
            className="field-bare"
          />
          {showLoading && <Loader2 size={14} className="animate-spin text-ink-subtle" />}
        </div>
        <button
          onClick={onClose}
          aria-label={t("Close")}
          className="btn btn-icon ms-auto"
        >
          <X size={20} />
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="ms-gutter flex w-[232px] shrink-0 flex-col gap-1 overflow-y-auto pb-6 pt-5">
          {showLoading ? (
            <RailSkeleton />
          ) : (
            <>
              <RailItem
                k={FAVS}
                label={`★ ${t("Favorites")}`}
                count={favorites.count}
                active={groupKey === FAVS}
                onClick={() => setGroupKey(FAVS)}
              />
              <RailItem
                k={ALL}
                label="All channels"
                count={scopedChannels.length}
                active={groupKey === ALL}
                onClick={() => setGroupKey(ALL)}
              />
              <div className="my-2 h-px shrink-0 bg-edge-soft" />
              {groups.map((g) => (
                <RailItem
                  key={g}
                  k={g}
                  label={g}
                  active={groupKey === g}
                  onClick={() => setGroupKey(g)}
                />
              ))}
            </>
          )}
        </aside>

        <div className="min-h-0 flex-1 overflow-y-auto pb-6 pe-gutter ps-6 pt-5">
          {showLoading ? (
            <CardGridSkeleton />
          ) : shown.length === 0 ? (
            <div className="empty-state h-full">
              {groupKey === FAVS ? <Star /> : <Tv />}
              <p>
                {groupKey === FAVS
                  ? t("No favorites yet. Star channels to pin them here.")
                  : t("No channels match. Try another group or paste a URL.")}
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(clamp(212px,12vw,280px),1fr))] gap-4">
                {shown.map((ch) => {
                  const programs = epgProgramsForChannel(ch, epg, tvgIdCounts);
                  const { current } = findCurrent(programs, now);
                  return (
                    <ChannelCard
                      key={`${ch.id}-${ch.url}`}
                      channel={ch}
                      current={current}
                      now={now}
                      inGuide={!!epg && epg.byChannel.size > 0}
                      onPlay={(c) => onPick({ name: c.name, url: c.url })}
                    />
                  );
                })}
              </div>
              {filtered.length > RENDER_CAP && (
                <p className="mt-6 text-center text-body text-ink-subtle">
                  {t("Showing {shown} of {total}. Refine the search to see more.", { shown: RENDER_CAP, total: formatNumber(filtered.length) })}
                </p>
              )}
            </>
          )}
        </div>
      </div>

      <footer className="flex shrink-0 items-center gap-3 border-t border-edge-soft px-gutter py-4">
        <div className="field flex flex-1 items-center gap-3 rounded-full!">
          <Link2 size={18} className="shrink-0 text-ink-subtle" />
          <input
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submitManual()}
            placeholder={t("Or paste a stream URL")}
            spellCheck={false}
            className="field-bare"
          />
        </div>
        <button
          onClick={submitManual}
          disabled={!/^https?:\/\//i.test(manual.trim())}
          className="btn btn-primary"
        >
          {t("Add")}
        </button>
      </footer>
    </div>
  );
}

function RailItem({
  label,
  count,
  active,
  onClick,
}: {
  k: string;
  label: string;
  count?: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-start text-label font-medium transition-colors ${
        active ? "bg-ink/10 text-ink" : "text-ink-muted hover:bg-elevated hover:text-ink"
      }`}
    >
      <FitText className="flex-1">{t(label)}</FitText>
      {count != null && (
        <span
          className={`ms-auto shrink-0 text-body ${active ? "text-ink-muted" : "text-ink-subtle"}`}
        >
          {count}
        </span>
      )}
    </button>
  );
}

function PlaylistDropdown({
  sources,
  playlists,
  value,
  onChange,
}: {
  sources: IptvPlaylistSource[];
  playlists: Map<string, IptvPlaylist>;
  value: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const activeLabel =
    value === ALL_PLAYLISTS
      ? "All playlists"
      : sources.find((s) => s.id === value)?.name ?? "Playlist";

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="btn"
      >
        <FitText className="max-w-[160px]">{t(activeLabel)}</FitText>
        <ChevronDown
          size={14}
          strokeWidth={2}
          className={`text-ink-subtle transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="absolute start-0 top-[calc(100%+6px)] z-[310] w-[240px] overflow-hidden rounded-xl border border-edge-soft bg-elevated shadow-[0_18px_50px_-15px_rgba(0,0,0,0.6)]">
          <PlaylistOption
            label="All playlists"
            sub={t("{n} channels", { n: sumChannels(playlists) })}
            active={value === ALL_PLAYLISTS}
            onClick={() => {
              onChange(ALL_PLAYLISTS);
              setOpen(false);
            }}
          />
          <div className="my-0.5 mx-2 h-px bg-edge-soft/60" />
          {sources.map((s) => {
            const pl = playlists.get(s.id);
            return (
              <PlaylistOption
                key={s.id}
                label={s.name}
                sub={pl ? t("{n} channels", { n: formatNumber(pl.channels.length) }) : t("Loading…")}
                active={value === s.id}
                onClick={() => {
                  onChange(s.id);
                  setOpen(false);
                }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

function PlaylistOption({
  label,
  sub,
  active,
  onClick,
}: {
  label: string;
  sub: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full flex-col gap-0.5 px-3.5 py-2.5 text-start transition-colors ${
        active ? "bg-ink/10 text-ink" : "text-ink-muted hover:bg-raised hover:text-ink"
      }`}
    >
      <FitText className="text-label font-medium">{t(label)}</FitText>
      <span className="text-caption text-ink-subtle">{sub}</span>
    </button>
  );
}

function sumChannels(playlists: Map<string, IptvPlaylist>): string {
  let total = 0;
  for (const p of playlists.values()) total += p.channels.length;
  return formatNumber(total);
}

function RailSkeleton() {
  return (
    <div className="flex flex-col gap-1.5">
      {Array.from({ length: 9 }).map((_, i) => (
        <div
          key={i}
          className="h-9 animate-[mvshimmer_1.2s_ease-in-out_infinite] rounded-lg bg-elevated"
          style={{ animationDelay: `${i * 60}ms` }}
        />
      ))}
    </div>
  );
}

function CardGridSkeleton() {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(clamp(212px,12vw,280px),1fr))] gap-4">
      {Array.from({ length: 15 }).map((_, i) => (
        <div
          key={i}
          className="flex animate-[mvshimmer_1.2s_ease-in-out_infinite] flex-col gap-2"
          style={{ animationDelay: `${i * 40}ms` }}
        >
          <div className="aspect-video w-full rounded-xl bg-elevated" />
          <div className="h-3 w-3/4 rounded bg-elevated" />
          <div className="h-2.5 w-1/2 rounded bg-elevated" />
        </div>
      ))}
    </div>
  );
}

const MVPICKER_KEYFRAMES = `
@keyframes mvpicker-in {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes mvshimmer {
  0%, 100% { opacity: 0.55; }
  50% { opacity: 0.9; }
}
`;
