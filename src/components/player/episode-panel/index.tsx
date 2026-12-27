import { ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { HarborLoader } from "@/components/harbor-loader";
import type { Meta } from "@/lib/cinemeta";
import { useDebridClients } from "@/lib/debrid/registry";
import type { PanelCorner } from "@/lib/player-chrome";
import { useSettings } from "@/lib/settings";
import { spoilerMaskFor } from "@/lib/spoilers";
import { registerStreamProxy } from "@/lib/stream-proxy";
import { preflightCheck } from "@/lib/streams/preflight";
import { episodeHint, shownEpisodes } from "@/lib/streams/episode-hint";
import { rememberSource } from "@/lib/streams/played-source";
import { resolveStream } from "@/lib/streams/resolve";
import type { ScoredStream } from "@/lib/streams/types";
import { useView, type PlayEpisode } from "@/lib/view";
import { playLocalAware } from "@/lib/local-library/playback";
import { localPlayerSrc } from "@/lib/local-library/player-src";
import { useT } from "@/lib/i18n";
import { EpisodeRow } from "./episode-row";
import { SeasonPicker } from "./season-picker";
import { StreamsView } from "./streams-view";
import { useSeasonBrowser } from "./use-season-browser";
import { streamRefOf } from "@/views/play-picker/picker-utils";
import { episodeLabel } from "@/lib/i18n/format";
import { FitText } from "@/components/fit-text";
import { useEscape } from "@/lib/use-escape";

function sameEpisode(a: PlayEpisode, b: PlayEpisode): boolean {
  if (a.kitsuStreamId && b.kitsuStreamId) return a.kitsuStreamId === b.kitsuStreamId;
  return (
    (a.imdbSeason ?? a.season) === (b.imdbSeason ?? b.season) &&
    (a.imdbEpisode ?? a.episode) === (b.imdbEpisode ?? b.episode)
  );
}

export function EpisodePanel({
  open,
  onClose,
  meta,
  currentEpisode,
  corner = "top-right",
  roomGuest = false,
  onHostAdvance,
  watchedFor,
  nextEp,
  onRestart,
}: {
  open: boolean;
  onClose: () => void;
  meta: Meta;
  currentEpisode: PlayEpisode | undefined;
  corner?: PanelCorner;
  roomGuest?: boolean;
  onHostAdvance?: (ep: PlayEpisode) => void;
  watchedFor?: (ep: PlayEpisode) => boolean;
  nextEp?: PlayEpisode | null;
  onRestart?: () => void;
}) {
  const t = useT();
  const { settings, update } = useSettings();
  const { openPicker, replacePlayerSrc } = useView();
  const debrids = useDebridClients();
  const { seasons, season, setSeason, episodes, loading } = useSeasonBrowser(
    meta,
    currentEpisode,
    open,
  );
  const nextSeason = seasons.find((n) => n > season);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [season]);
  const [expandedEp, setExpandedEp] = useState<string | null>(null);
  const [pickingFor, setPickingFor] = useState<PlayEpisode | null>(null);
  const [resolvingFor, setResolvingFor] = useState<PlayEpisode | null>(null);
  useEffect(() => {
    if (!open) {
      setExpandedEp(null);
      setPickingFor(null);
      setResolvingFor(null);
    }
  }, [open]);
  useEscape(open, () => (pickingFor ? setPickingFor(null) : onClose()));
  const manualMode = !settings.instantPlay;
  const handlePlay = (ep: PlayEpisode) => {
    if (roomGuest) return;
    const streamFlow = () => {
      if (manualMode) {
        setPickingFor(ep);
      } else {
        onClose();
        openPicker(meta, ep, { autoPlay: true });
      }
    };
    playLocalAware({
      meta,
      episode: ep,
      mode: settings.localPlaybackMode,
      source: "manual",
      playLocal: (e, o) => {
        onClose();
        replacePlayerSrc({ ...localPlayerSrc(e), startFromZero: o?.fromStart });
      },
      playStream: streamFlow,
      setMode: (m) => update({ localPlaybackMode: m }),
    });
  };
  const handlePickStream = async (stream: ScoredStream) => {
    if (!pickingFor || roomGuest) return;
    if (!stream.url && stream.externalUrl) return;
    const ep = pickingFor;
    setResolvingFor(ep);
    try {
      const known = await episodeHint(meta, ep, ep.imdbId, settings.tmdbKey);
      const hint = known && { ...known, byHand: true };
      const r = await resolveStream(stream, debrids, new AbortController().signal, true, false, hint);
      if (!r.ok) {
        setResolvingFor(null);
        return;
      }
      let playUrl = r.data.url;
      if (r.data.headers && Object.keys(r.data.headers).length > 0) {
        try {
          const proxied = await registerStreamProxy(r.data.url, r.data.headers);
          playUrl = proxied.url;
        } catch {
          setResolvingFor(null);
          return;
        }
      }
      const skipPreflight = r.via === "p2p" || r.via === "direct";
      const preflight = skipPreflight
        ? ({ ok: true } as const)
        : await preflightCheck(playUrl).catch(() => ({ ok: true } as const));
      if (!preflight.ok && preflight.reason === "stub") {
        setResolvingFor(null);
        return;
      }
      onHostAdvance?.(ep);
      const streamRef = streamRefOf(stream, r.data);
      rememberSource(streamRef, { stream, url: r.data.url, packFiles: r.data.chosen?.videos });
      replacePlayerSrc({
        meta,
        episode: ep,
        covers: r.data.episodes ? shownEpisodes(r.data.episodes, hint, ep.episode) : undefined,
        url: playUrl,
        title: stream.parsedTitle ?? stream.title ?? stream.name ?? meta.name,
        notWebReady: !stream.url && !!stream.infoHash,
        subtitles: [],
        streamRef,
      });
      onClose();
    } catch {
      setResolvingFor(null);
    }
  };
  return (
    <div
      aria-hidden={!open}
      className={`pointer-events-${open ? "auto" : "none"} absolute inset-0 z-30`}
    >
      {resolvingFor && (
        <div className="pointer-events-auto absolute inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/82 backdrop-blur-md animate-in fade-in duration-150">
          <HarborLoader size="md" caption={t("Connecting")} />
          <p className="text-label text-white/75">
            {t("Loading {label}", {
              label: `${episodeLabel(resolvingFor.imdbSeason ?? resolvingFor.season, resolvingFor.imdbEpisode ?? resolvingFor.episode)}${
                resolvingFor.name ? ` · ${resolvingFor.name}` : ""
              }`,
            })}
          </p>
        </div>
      )}
      <button
        aria-label={t("Dismiss episode panel")}
        onClick={onClose}
        tabIndex={open ? 0 : -1}
        className={`absolute inset-0 cursor-default bg-black/35 transition-opacity duration-300 ${
          open ? "opacity-100" : "opacity-0"
        }`}
      />
      <aside
        role="dialog"
        dir="rtl"
        aria-label={t("Up next")}
        className={`absolute top-0 flex h-full w-full max-w-[440px] flex-col overflow-hidden bg-surface shadow-[0_30px_80px_-30px_rgba(0,0,0,0.85)] transition-transform duration-300 ease-out ${
          corner === "top-left" || corner === "bottom-left" ? "left-0 border-r border-edge-soft" : "right-0 border-l border-edge-soft"
        } ${
          open
            ? "translate-x-0"
            : corner === "top-left" || corner === "bottom-left"
              ? "-translate-x-full"
              : "translate-x-full"
        }`}
      >
        {pickingFor ? (
          <StreamsView
            meta={meta}
            episode={pickingFor}
            onBack={() => setPickingFor(null)}
            onClose={onClose}
            onPick={handlePickStream}
          />
        ) : (
          <>
            <header className="flex items-center justify-between gap-3 px-6 pb-4 pt-7">
              <div className="min-w-0 flex-1">
                <p className="text-caption font-semibold text-ink-subtle">
                  {t("Up Next")}
                </p>
                <FitText as="h2" lines={3} data-no-translate className="mt-1 font-display text-title font-semibold leading-tight text-ink">
                  {meta.name}
                </FitText>
              </div>
              <button
                aria-label={t("Close")}
                onClick={onClose}
                className="btn btn-icon"
              >
                <X size={18} strokeWidth={2.2} />
              </button>
            </header>
            <div className="flex items-center justify-between gap-3 px-6 pb-3">
              {currentEpisode ? (
                <FitText as="p" lines={2} dir="rtl" className="min-w-0 text-body text-ink-subtle">
                  {t("Now playing: {label}", {
                    label: `${episodeLabel(currentEpisode.imdbSeason ?? currentEpisode.season, currentEpisode.imdbEpisode ?? currentEpisode.episode)}${
                      currentEpisode.name ? ` · ${currentEpisode.name}` : ""
                    }`,
                  })}
                </FitText>
              ) : (
                <span />
              )}
              {seasons.length > 1 && (
                <SeasonPicker seasons={seasons} active={season} onChange={setSeason} />
              )}
            </div>
            <div ref={listRef} className="flex-1 overflow-y-auto px-4 pb-8 pt-2">
              {loading && episodes.length === 0 && (
                <div className="flex items-center justify-center py-16">
                  <HarborLoader size="sm" />
                </div>
              )}
              {!loading && episodes.length === 0 && (
                <p className="px-2 py-10 text-center text-label text-ink-muted">
                  {t("No episodes found for this season.")}
                </p>
              )}
              {episodes.length > 0 && (
                <div className="flex flex-col gap-3">
                  {episodes.map((ep) => {
                    const key = `${ep.season}:${ep.episode}`;
                    const isCurrent = !!currentEpisode && sameEpisode(ep, currentEpisode);
                    const isNextUp = !!nextEp && !nextEp.meta && sameEpisode(ep, nextEp);
                    return (
                      <EpisodeRow
                        key={key}
                        episode={ep}
                        expanded={expandedEp === key}
                        onToggle={() => setExpandedEp((cur) => (cur === key ? null : key))}
                        onPlay={() => {
                          if (isCurrent) {
                            if (roomGuest) return;
                            onRestart?.();
                            onClose();
                          } else {
                            handlePlay(ep);
                          }
                        }}
                        isCurrent={isCurrent}
                        watched={watchedFor?.(ep) ?? false}
                        spoiler={spoilerMaskFor(settings, {
                          watched: isCurrent || (watchedFor?.(ep) ?? false),
                          isNextUp,
                        })}
                      />
                    );
                  })}
                </div>
              )}
              {!loading && nextSeason !== undefined && (
                <button
                  onClick={() => setSeason(nextSeason)}
                  className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-elevated px-4 py-3.5 text-label font-semibold text-ink ring-1 ring-edge-soft transition-colors hover:bg-raised"
                >
                  {t("Season {n}", { n: nextSeason })}
                  <ChevronRight size={16} strokeWidth={2.4} className="dir-icon" />
                </button>
              )}
            </div>
            <footer className="border-t border-edge-soft/60 px-6 py-4 text-body text-ink-subtle">
              {manualMode
                ? t("Manual mode: clicking Play opens the source picker here.")
                : t("Instant Play: clicking Play queues the next stream automatically.")}
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
