import { Check, Download, ExternalLink, Loader2, Play, Zap } from "lucide-react";
import { CopyLinkButton, resolveStreamLink } from "@/components/player/copy-link-button";
import { FormatBadge, streamBadges } from "@/components/format-badge";
import { HostMatchChip } from "@/components/host-match-chip";
import type { Meta } from "@/lib/cinemeta";
import { useDebridClients } from "@/lib/debrid/registry";
import { t } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import type { ScoredStream } from "@/lib/streams/types";
import { directStreamAvailable } from "@/lib/torrent/stremio-stream";
import type { PlayEpisode } from "@/lib/view";
import { EditionChip } from "./edition-chip";
import { anyStreamCached, confirmationLabel, hasUncachedMarker } from "./picker-utils";
import { PlayProvenance } from "./play-provenance";
import { StreamFacts, StreamFile, StreamQuality } from "./stream-facts";

export function PrimaryCard({
  meta,
  episode,
  stream,
  debrids,
  addonLogo,
  onPlay,
  onCache,
  resolving,
  queued,
  inSession,
  isPreviouslyPlayed = false,
  match = null,
}: {
  meta: Meta;
  episode?: PlayEpisode;
  stream: ScoredStream;
  debrids: ReturnType<typeof useDebridClients>;
  addonLogo: string | null;
  onPlay: () => void;
  onCache: () => void;
  resolving: boolean;
  queued: boolean;
  inSession: boolean;
  isPreviouslyPlayed?: boolean;
  match?: "same" | "close" | null;
}) {
  const { settings } = useSettings();
  const cachedDebrids = debrids.filter((d) => stream.cached[d.slug]);
  const libraryDebrids = debrids.filter((d) => stream.inLibrary[d.slug]);
  const cachedDebrid = cachedDebrids[0] ?? null;
  const externalOnly = !stream.url && !stream.infoHash && !!(stream.externalUrl || stream.ytId);
  const link = resolveStreamLink(stream);
  const addonCached = anyStreamCached(stream);
  const isCached =
    (stream.url != null && !stream.infoHash && !hasUncachedMarker(stream)) ||
    cachedDebrid != null ||
    addonCached ||
    isPreviouslyPlayed;
  const queueTarget = debrids.find((d) => d.queueCache);
  const canStream = !isCached && directStreamAvailable(stream);
  const badges = settings.showQualityBadge ? streamBadges(stream) : [];
  const titleConfirmation = !episode ? confirmationLabel(meta, stream) : null;

  return (
    <section className="relative overflow-hidden rounded-xl border border-edge-soft/70 bg-canvas/85 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.7)]">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-ink/12 to-transparent" />

      <div className="flex min-w-0 flex-col gap-6 p-7">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <StreamQuality stream={stream} className="text-title" />
            <HostMatchChip match={match} long />
          </div>
          {titleConfirmation && <p className="text-body font-bold text-ink-subtle">{titleConfirmation}</p>}
          <StreamFacts stream={stream} />
          {settings.pickerShowFilename && (
            <div className="text-caption leading-relaxed text-ink-subtle empty:hidden">
              <StreamFile stream={stream} wrap />
            </div>
          )}
          {badges.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {badges.map((k) => (
                <FormatBadge key={k} kind={k} size="md" />
              ))}
            </div>
          )}

          {(cachedDebrid || addonCached || queued || (debrids.length > 0 && !stream.url) || stream.remux || stream.releaseGroupNormalized || stream.edition) && (
            <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
              {libraryDebrids.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-body font-semibold text-accent">
                  <Zap size={13} fill="currentColor" strokeWidth={0} />
                  {t("In your {name} library", { name: libraryDebrids.map((d) => d.name).join(" + ") })}
                </span>
              ) : cachedDebrids.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-body font-semibold text-ink-muted">
                  <Zap size={13} fill="currentColor" strokeWidth={0} />
                  {t("Cached on {name}", { name: cachedDebrids.map((d) => d.name).join(" + ") })}
                </span>
              ) : addonCached ? (
                <span className="inline-flex items-center gap-1.5 text-body font-semibold text-ink-muted">
                  <Zap size={13} fill="currentColor" strokeWidth={0} />
                  {t("Cached")}
                </span>
              ) : queued ? (
                <span className="inline-flex items-center gap-1.5 text-body font-semibold text-emerald-300">
                  <Check size={13} strokeWidth={2.5} />
                  {t("Queued on {name}", { name: queueTarget?.name ?? "Debrid" })}
                </span>
              ) : debrids.length > 0 && !stream.url ? (
                <span className="inline-flex items-center gap-1.5 text-body font-medium text-ink-subtle">
                  <Download size={12} strokeWidth={2.2} />
                  {t("Not cached yet")}
                </span>
              ) : null}
              {stream.remux && (
                <span className="inline-flex h-[26px] items-center rounded-full bg-canvas/95 px-2.5 text-caption font-extrabold text-ink ring-1 ring-edge">
                  REMUX
                </span>
              )}
              {stream.releaseGroupNormalized && (
                <span className="inline-flex h-[26px] items-center rounded-full bg-canvas/45 px-2.5 text-caption font-bold text-ink-muted ring-1 ring-edge-soft">
                  {stream.releaseGroup ?? stream.releaseGroupNormalized}
                </span>
              )}
              <EditionChip stream={stream} />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-5">
          {externalOnly ? (
            <button
              onClick={onPlay}
              className="group flex h-14 items-center gap-3 rounded-full border border-ink/30 bg-ink/[0.04] px-7 text-field font-semibold text-ink transition-[transform,background-color,opacity] duration-200 hover:scale-[1.02] hover:bg-ink/[0.08] active:scale-[0.98]"
            >
              <ExternalLink size={18} strokeWidth={2.2} />
              {t("Open in browser")}
            </button>
          ) : isCached ? (
            <button
              onClick={onPlay}
              disabled={resolving}
              className="btn btn-lg btn-primary group disabled:cursor-wait"
            >
              {resolving ? (
                <Loader2 size={20} className="animate-spin" />
              ) : (
                <Play
                  size={20}
                  fill="currentColor"
                  strokeWidth={0}
                  className="transition-transform group-hover:translate-x-0.5"
                />
              )}
              {t(resolving ? "Connecting" : inSession ? "Play Together" : "Play")}
            </button>
          ) : queued ? (
            <button
              disabled
              className="flex h-14 items-center gap-3 rounded-full bg-emerald-400/15 px-7 text-label font-semibold text-emerald-300 ring-1 ring-emerald-400/40"
            >
              <Check size={18} strokeWidth={2.5} />
              {t("Queued on {name}", { name: queueTarget?.name ?? "Debrid" })}
            </button>
          ) : queueTarget ? (
            <button
              onClick={onCache}
              disabled={resolving}
              className="group flex h-14 items-center gap-3 rounded-full border border-accent/55 bg-accent/12 px-7 text-field font-semibold text-accent transition-[transform,background-color,opacity] duration-200 hover:scale-[1.02] hover:bg-accent/20 active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"
            >
              {resolving ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <Download size={18} strokeWidth={2.4} />
              )}
              {resolving ? t("Sending to {name}", { name: queueTarget.name }) : t("Cache on {name}", { name: queueTarget.name })}
            </button>
          ) : canStream ? (
            <button
              onClick={onPlay}
              disabled={resolving}
              className="btn btn-lg btn-primary group disabled:cursor-wait"
            >
              {resolving ? (
                <Loader2 size={20} className="animate-spin" />
              ) : (
                <Play
                  size={20}
                  fill="currentColor"
                  strokeWidth={0}
                  className="transition-transform group-hover:translate-x-0.5"
                />
              )}
              {t(resolving ? "Connecting" : inSession ? "Stream Together" : "Start streaming")}
            </button>
          ) : (
            <button
              disabled
              className="flex h-14 items-center gap-3 rounded-full bg-canvas/60 px-7 text-label font-semibold text-ink-subtle ring-1 ring-edge-soft"
            >
              {t("Not cached")}
            </button>
          )}
          <PlayProvenance stream={stream} debrids={debrids} isCached={isCached} addonLogo={addonLogo} />
          {link && (
            <CopyLinkButton
              url={link}
              size={15}
              className="h-9 w-9 ring-1 ring-edge-soft/60"
            />
          )}
        </div>
      </div>
    </section>
  );
}
