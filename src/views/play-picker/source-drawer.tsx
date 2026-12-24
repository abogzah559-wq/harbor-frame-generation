import { ChevronDown, Download, ExternalLink, Loader2, Play, Zap } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AddonLogo, AddonLogoStack } from "@/components/addon-logo";
import { CopyLinkButton, resolveStreamLink } from "@/components/player/copy-link-button";
import { FormatBadge } from "@/components/format-badge";
import { HostMatchChip } from "@/components/host-match-chip";
import { useDebridClients } from "@/lib/debrid/registry";
import { t } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import type { ScoredStream } from "@/lib/streams/types";
import { EditionChip } from "./edition-chip";
import {
  addonInstanceKey,
  anyStreamCached,
  buildAddonOptions,
  contributorLabel,
  tierChipBadges,
} from "./picker-utils";
import { StreamFacts, StreamFile, StreamQuality } from "./stream-facts";

export function SourceDrawer({
  open,
  onToggle,
  count,
  addonCount,
  usedAddons,
  streams,
  debrids,
  getAddonLogo,
  matchFor,
  onPlay,
  resolvingId,
}: {
  open: boolean;
  onToggle: () => void;
  count: number;
  addonCount: number;
  usedAddons: Array<{ id: string; name: string; logo: string | null }>;
  streams: ScoredStream[];
  debrids: ReturnType<typeof useDebridClients>;
  getAddonLogo: (addonId: string) => string | null;
  matchFor?: (s: ScoredStream) => "same" | "close" | null;
  onPlay: (s: ScoredStream) => void;
  resolvingId: string | null;
}) {
  const [addonFilter, setAddonFilter] = useState("all");
  const addonOptions = useMemo(() => buildAddonOptions(streams), [streams]);
  const shown = useMemo(
    () => (addonFilter === "all" ? streams : streams.filter((s) => addonInstanceKey(s) === addonFilter)),
    [streams, addonFilter],
  );
  useEffect(() => {
    if (addonFilter !== "all" && !addonOptions.some((o) => o.id === addonFilter)) setAddonFilter("all");
  }, [addonOptions, addonFilter]);
  return (
    <div className="flex flex-col gap-4">
      <button
        onClick={onToggle}
        className="group flex w-fit items-center gap-3 rounded-full border border-edge-soft/70 bg-canvas/70 px-4 py-2 text-caption font-semibold text-ink-muted transition-all hover:border-edge hover:bg-canvas/90 hover:text-ink"
      >
        <ChevronDown
          size={14}
          className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`}
        />
        <span>{open ? t("Hide all sources") : t("All sources")}</span>
        <span className="text-ink-subtle/80">{count}</span>
        {usedAddons.length > 0 && (
          <span className="flex items-center gap-2">
            <AddonLogoStack addons={usedAddons} size="sm" max={5} />
            <span className="text-ink-subtle/80">
              {t("{n} addons", { n: addonCount })}
            </span>
          </span>
        )}
      </button>
      {open && addonOptions.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <AddonPill active={addonFilter === "all"} onClick={() => setAddonFilter("all")} label={t("All")} count={streams.length} />
          {addonOptions.map((o) => (
            <AddonPill
              key={o.id}
              active={addonFilter === o.id}
              onClick={() => setAddonFilter(o.id)}
              label={o.name}
              count={o.count}
            />
          ))}
        </div>
      )}
      {open && (
        <ul className="overflow-hidden rounded-xl border border-edge-soft/60 bg-canvas/80">
          {shown.slice(0, 80).map((s, i) => (
            <SourceRow
              key={`${s.addonId}-${s.infoHash ?? s.url ?? i}`}
              stream={s}
              debrids={debrids}
              addonLogo={getAddonLogo(s.addonId)}
              match={matchFor ? matchFor(s) : null}
              onPlay={() => onPlay(s)}
              resolving={resolvingId !== null && s.infoHash === resolvingId}
              divider={i > 0}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function AddonPill({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
}) {
  return (
    <button
      onClick={onClick}
      className={`chip ${active ? "chip-on" : ""}`}
    >
      <span className="max-w-[180px] truncate">{label}</span>
      <span className={active ? "text-canvas/70" : "text-ink-subtle/80"}>{count}</span>
    </button>
  );
}

function SourceRow({
  stream,
  debrids,
  addonLogo,
  match,
  onPlay,
  resolving,
  divider,
}: {
  stream: ScoredStream;
  debrids: ReturnType<typeof useDebridClients>;
  addonLogo: string | null;
  match: "same" | "close" | null;
  onPlay: () => void;
  resolving: boolean;
  divider: boolean;
}) {
  const { settings } = useSettings();
  const cachedDebrids = debrids.filter((d) => stream.cached[d.slug]);
  const libraryDebrids = debrids.filter((d) => stream.inLibrary[d.slug]);
  const addonCached = anyStreamCached(stream);
  const link = resolveStreamLink(stream);

  return (
    <li className={divider ? "border-t border-edge-soft/30" : ""}>
      <button
        onClick={onPlay}
        disabled={resolving}
        className="group flex w-full items-start gap-4 px-5 py-4 text-start transition-colors hover:bg-ink/5 disabled:cursor-wait disabled:opacity-60"
      >
        <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
          {tierChipBadges(stream).map((k) => (
            <FormatBadge key={k} kind={k} size="md" />
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
            <StreamQuality stream={stream} className="text-label" />
            <EditionChip stream={stream} />
          </div>
          <StreamFacts stream={stream} />
          {settings.pickerShowFilename && (
            <div className="text-caption leading-relaxed text-ink-subtle empty:hidden">
              <StreamFile stream={stream} wrap />
            </div>
          )}
          <p className="flex items-center gap-2 text-caption text-ink-subtle">
            <AddonLogo addonId={stream.addonId} addonName={stream.addonName} manifestLogo={addonLogo} size="sm" />
            <bdi>{t(contributorLabel(stream))}</bdi>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3 pt-0.5">
          {link && <CopyLinkButton url={link} />}
          <HostMatchChip match={match} />
          {libraryDebrids.length > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-body font-bold text-accent">
              <Zap size={12} fill="currentColor" strokeWidth={0} />
              {t("In {name}", { name: libraryDebrids.map((d) => d.name).join(" + ") })}
            </span>
          ) : cachedDebrids.length > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-body font-semibold text-ink-muted">
              <Zap size={11} strokeWidth={2} />
              {t("Cached on {name}", { name: cachedDebrids.map((d) => d.name).join(" + ") })}
            </span>
          ) : addonCached ? (
            <span className="inline-flex items-center gap-1.5 text-body font-semibold text-ink-muted">
              <Zap size={11} strokeWidth={2} />
              {t("Cached")}
            </span>
          ) : !stream.url && !stream.infoHash && (stream.externalUrl || stream.ytId) ? (
            <span className="inline-flex items-center gap-1.5 text-body font-semibold text-ink-subtle">
              <ExternalLink size={11} strokeWidth={2.2} />
              {t("External")}
            </span>
          ) : !stream.url ? (
            <span className="inline-flex items-center gap-1.5 text-body font-semibold text-ink-subtle">
              <Download size={11} strokeWidth={2.2} />
              {debrids.length === 0 && stream.infoHash ? t("Start streaming") : t("Cache")}
            </span>
          ) : null}
          {resolving ? (
            <Loader2 size={16} className="animate-spin text-ink-muted" />
          ) : !stream.url && !stream.infoHash && (stream.externalUrl || stream.ytId) ? (
            <ExternalLink
              size={14}
              strokeWidth={2.2}
              className="text-ink-muted/50 transition-all group-hover:text-ink"
            />
          ) : (
            <Play
              size={15}
              fill="currentColor"
              strokeWidth={0}
              className="text-ink-muted/50 transition-all group-hover:translate-x-0.5 group-hover:text-ink"
            />
          )}
        </div>
      </button>
    </li>
  );
}
