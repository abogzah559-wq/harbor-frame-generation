import { EpisodeName } from "@/components/episode-name";
import { ChevronLeft, X } from "lucide-react";
import { useCallback, useMemo } from "react";
import { resolveAddonLogo } from "@/components/addon-logo";
import { HarborLoader } from "@/components/harbor-loader";
import { useAuth } from "@/lib/auth";
import type { Meta } from "@/lib/cinemeta";
import { useDebridClients } from "@/lib/debrid/registry";
import { useSettings } from "@/lib/settings";
import type { ScoredStream } from "@/lib/streams/types";
import { hasCachedMarker } from "@/lib/streams/cached";
import type { PlayEpisode } from "@/lib/view";
import { useAddons } from "@/views/play-picker/use-addons";
import { useImdbId } from "@/views/play-picker/use-imdb-id";
import { usePipelineResult } from "@/views/play-picker/use-pipeline-result";
import { useStreamIds } from "@/views/play-picker/use-stream-ids";
import { useEpisodeHint } from "@/views/play-picker/use-episode-hint";
import { releaseEpisode } from "@/lib/streams/episode-hint";
import { useT } from "@/lib/i18n";
import { streamMatchesLangs, wantedLangs } from "../stream-switcher/lang-utils";
import { AddonGroup } from "./addon-group";
import { episodeLabel } from "@/lib/i18n/format";
import { FitText } from "@/components/fit-text";

export function StreamsView({
  meta,
  episode,
  onBack,
  onClose,
  onPick,
}: {
  meta: Meta;
  episode: PlayEpisode;
  onBack: () => void;
  onClose: () => void;
  onPick: (stream: ScoredStream) => void;
}) {
  const t = useT();
  const { authKey } = useAuth();
  const { settings } = useSettings();
  const debrids = useDebridClients();
  const { addons } = useAddons(authKey, settings);
  const imdbId = useImdbId(meta, settings.tmdbKey).id;
  const numbers = useEpisodeHint(meta, episode, imdbId, settings.tmdbKey);
  const searched = useMemo(() => releaseEpisode(episode, numbers.hint), [episode, numbers.hint]);
  const streamIds = useStreamIds(meta, searched, imdbId, false, !numbers.ready);
  const { result, loading, pipelineDone } = usePipelineResult({
    meta,
    episode,
    searched,
    imdbId,
    streamIds,
    addons,
    debrids,
    settings,
    strictMode: settings.streamFilterLevel === "strict",
    filterDisabled: settings.streamFilterLevel === "off",
  });

  const isCached = useCallback(
    (s: ScoredStream) =>
      s.url != null ||
      debrids.some((d) => s.cached[d.slug] === true || s.inLibrary[d.slug] === true) ||
      hasCachedMarker(s),
    [debrids],
  );

  // Like the source list before playback: other languages only when there is nothing else.
  const streams = useMemo(() => {
    const all = result?.picker.all ?? [];
    const langs = settings.requirePreferredLanguage && settings.preferredLanguages.length > 0 ? wantedLangs(settings, meta) : [];
    const mine = langs.length > 0 ? all.filter((s) => streamMatchesLangs(s, langs)) : [];
    return mine.length > 0 ? mine : all;
  }, [result, settings, meta]);

  const groups = useMemo(() => {
    const byAddon = new Map<
      string,
      { addonId: string; addonName: string; addonLogo: string | null; streams: ScoredStream[] }
    >();
    for (const stream of streams) {
      const existing = byAddon.get(stream.addonId);
      if (existing) {
        existing.streams.push(stream);
        continue;
      }
      const addon = addons?.find((a) => a.manifest?.id === stream.addonId);
      byAddon.set(stream.addonId, {
        addonId: stream.addonId,
        addonName: stream.addonName ?? addon?.manifest?.name ?? stream.addonId,
        addonLogo: resolveAddonLogo(addon?.manifest?.logo, addon?.transportUrl),
        streams: [stream],
      });
    }
    const arr = [...byAddon.values()];
    arr.sort((a, b) => {
      const aCached = a.streams.filter(isCached).length;
      const bCached = b.streams.filter(isCached).length;
      if (aCached !== bCached) return bCached - aCached;
      return b.streams.length - a.streams.length;
    });
    return arr;
  }, [streams, addons, isCached]);

  const totalStreams = streams.length;
  const epLabel = episodeLabel(episode.imdbSeason ?? episode.season, episode.imdbEpisode ?? episode.episode);

  return (
    <>
      <header className="flex items-center gap-2 px-4 pb-4 pt-7">
        <button
          aria-label={t("Back")}
          onClick={onBack}
          className="btn btn-icon"
        >
          <ChevronLeft size={20} strokeWidth={2.2} className="dir-icon" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-caption font-semibold text-ink-subtle">
            {epLabel}
          </p>
          <FitText as="h2" lines={2} data-no-translate className="mt-0.5 font-display text-heading font-semibold leading-tight text-ink">
            <EpisodeName name={episode.name} number={episode.episode} />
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
      <div className="flex-1 overflow-y-auto px-4 pb-6">
        {loading && totalStreams === 0 && (
          <div className="flex flex-col items-center justify-center gap-3 py-16">
            <HarborLoader size="sm" />
            <p className="text-body text-ink-subtle">{t("Searching sources…")}</p>
          </div>
        )}
        {!loading && totalStreams === 0 && pipelineDone && (
          <p className="px-2 py-10 text-center text-label text-ink-muted">
            {t("No sources found for this episode.")}
          </p>
        )}
        {totalStreams > 0 && (
          <>
            <div className="mb-3 flex items-center justify-between text-caption text-ink-subtle">
              <span>
                {totalStreams === 1
                  ? t("{n} source across {count} addons", { n: totalStreams, count: groups.length })
                  : t("{n} sources across {count} addons", { n: totalStreams, count: groups.length })}
              </span>
              {!pipelineDone && (
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
                  {t("loading more…")}
                </span>
              )}
            </div>
            <div className="flex flex-col gap-3">
              {groups.map((g, idx) => (
                <AddonGroup
                  key={g.addonId}
                  addonId={g.addonId}
                  addonName={g.addonName}
                  addonLogo={g.addonLogo}
                  streams={g.streams}
                  isCached={isCached}
                  defaultOpen={idx === 0}
                  onPick={onPick}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}
