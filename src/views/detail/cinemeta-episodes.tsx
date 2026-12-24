import { untilArabic, useArabicEpisode } from "@/lib/arabic-text";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Meta } from "@/lib/cinemeta";
import { EpisodeWatchedMenu, type WatchedMenuTarget } from "@/components/episode-watched-menu";
import { FitText } from "@/components/fit-text";
import { manualWatchedState, manualWatchedVersion, subscribeManualWatched } from "@/lib/manual-watched";
import { getLastSeason, setLastSeason } from "@/lib/last-season";
import { lastPlayedEpisode } from "@/lib/resume";
import { Poster } from "@/components/poster";
import { useSettings } from "@/lib/settings";
import { useLocalAwareSeriesPlay } from "@/lib/local-library/use-series-play";
import { useT, formatDate } from "@/lib/i18n";
import { EpisodeDownloadButton } from "./episode-download-button";
import { EpisodeNumber, EpisodePlayMark, EpisodeWatched } from "./episode-marks";
import { SeasonMenu } from "./series-episodes/season-menu";
import { episodeLabel } from "@/lib/i18n/format";

type Translator = (key: string, vars?: Record<string, string | number>) => string;

type CinemetaVideo = NonNullable<Meta["videos"]>[number];

function pickDefaultSeason(metaId: string, seasons: number[]): number {
  const has = (n: number) => seasons.includes(n);
  const saved = getLastSeason(metaId);
  if (saved != null && has(saved)) return saved;
  const lp = lastPlayedEpisode(metaId);
  if (lp && has(lp.season)) return lp.season;
  const real = seasons.filter((s) => s > 0);
  return real[real.length - 1] ?? seasons[seasons.length - 1] ?? 1;
}

export function CinemetaEpisodes({
  meta,
  videos,
}: {
  meta: Meta;
  videos: NonNullable<Meta["videos"]>;
}) {
  const t = useT();
  useSyncExternalStore(subscribeManualWatched, manualWatchedVersion);
  const [watchedMenu, setWatchedMenu] = useState<WatchedMenuTarget | null>(null);
  const openWatchedMenu = (e: React.MouseEvent, season: number, episode: number, watched: boolean) => {
    e.preventDefault();
    setWatchedMenu({ x: e.clientX, y: e.clientY, season, episode, watched });
  };
  const grouped = useMemo(() => {
    const map = new Map<number, CinemetaVideo[]>();
    const flat: CinemetaVideo[] = [];
    for (const v of videos) {
      if (v.season == null || (v.episode ?? v.number) == null) {
        flat.push(v);
        continue;
      }
      const arr = map.get(v.season) ?? [];
      arr.push(v);
      map.set(v.season, arr);
    }
    const numbered = Array.from(map.entries())
      .sort(([a], [b]) => a - b)
      .map(([s, eps]) => ({
        seasonNumber: s,
        episodes: eps.slice().sort((a, b) => ((a.episode ?? a.number) ?? 0) - ((b.episode ?? b.number) ?? 0)),
      }));
    if (flat.length > 0 && numbered.length === 0) {
      flat.sort((a, b) => (a.released ?? "").localeCompare(b.released ?? ""));
      return [{ seasonNumber: -1, episodes: flat }];
    }
    return numbered;
  }, [videos]);

  const allEpisodesOrdered = useMemo(
    () =>
      grouped.flatMap((g) =>
        g.episodes.map((ep, i) => ({
          season: ep.season ?? 0,
          episode: ep.episode ?? ep.number ?? (ep.season == null ? i + 1 : 1),
        })),
      ),
    [grouped],
  );

  const [active, setActive] = useState<number>(() =>
    pickDefaultSeason(meta.id, grouped.map((g) => g.seasonNumber)),
  );
  const userPickedRef = useRef(false);

  useEffect(() => {
    userPickedRef.current = false;
  }, [meta.id]);

  useEffect(() => {
    if (userPickedRef.current) return;
    setActive(pickDefaultSeason(meta.id, grouped.map((g) => g.seasonNumber)));
  }, [meta.id, grouped.length]);

  if (grouped.length === 0) return null;
  const activeEps = grouped.find((g) => g.seasonNumber === active)?.episodes ?? [];

  return (
    <div data-episodes className="flex scroll-mt-24 flex-col gap-6">
      <div className="flex items-center justify-between gap-6">
        <div className="flex flex-col gap-1">
          <h3 className="section-title">{t("Episodes")}</h3>
          <p className="text-label text-ink-muted">
            {activeEps.length === 1
              ? t("{n} episode", { n: activeEps.length })
              : t("{n} episodes", { n: activeEps.length })}
          </p>
        </div>
        {grouped.length > 1 && (
          <SeasonDropdown
            seasons={grouped.map((g) => g.seasonNumber)}
            active={active}
            onChange={(n) => {
              userPickedRef.current = true;
              setLastSeason(meta.id, n);
              setActive(n);
            }}
          />
        )}
      </div>
      <div className="flex flex-col gap-1">
        {activeEps.map((ep, i) => {
          const season = ep.season ?? 0;
          const epNumber = ep.episode ?? ep.number ?? (ep.season == null ? i + 1 : 1);
          return (
            <CinemetaEpisodeRow
              key={ep.id ?? `${ep.season ?? "x"}-${ep.episode ?? i}`}
              meta={meta}
              ep={ep}
              flatIndex={ep.season == null ? i + 1 : undefined}
              watched={manualWatchedState(meta.id, season, epNumber) === true}
              onContextMenu={openWatchedMenu}
            />
          );
        })}
      </div>
      {watchedMenu && (
        <EpisodeWatchedMenu
          metaId={meta.id}
          meta={{ type: "series", name: meta.name, poster: meta.poster, background: meta.background }}
          target={watchedMenu}
          allEpisodes={allEpisodesOrdered}
          onClose={() => setWatchedMenu(null)}
        />
      )}
    </div>
  );
}

export function CinemetaEpisodeRow({
  meta,
  ep: given,
  flatIndex,
  watched = false,
  onContextMenu,
}: {
  meta: Meta;
  ep: CinemetaVideo;
  flatIndex?: number;
  watched?: boolean;
  onContextMenu?: (e: React.MouseEvent, season: number, episode: number, watched: boolean) => void;
}) {
  const ep = useArabicEpisode(given);
  const t = useT();
  const playLocalAware = useLocalAwareSeriesPlay();
  const { settings } = useSettings();
  const aired = ep.released ?? ep.firstAired ?? null;
  const epNumber = ep.episode ?? ep.number ?? flatIndex ?? 1;
  const season = ep.season ?? 0;
  const playEpisode = {
    season: ep.season ?? 0,
    episode: epNumber,
    name: ep.name || ep.title || undefined,
    videoId: ep.id || undefined,
    still: ep.thumbnail || undefined,
    overview: undefined,
  };
  return (
    <div
      data-no-card-ring
      onContextMenu={onContextMenu ? (e) => onContextMenu(e, season, epNumber, watched) : undefined}
      className="group -mx-4 flex items-center gap-2 rounded-lg px-4 py-4 transition-colors hover:bg-elevated"
    >
      <button
        onClick={() =>
          playLocalAware({
            meta,
            episode: playEpisode,
            opts: { autoPlay: settings.instantPlay || settings.seasonSourceLock },
          })
        }
        className="flex min-w-0 flex-1 items-center gap-6 text-start"
      >
        <div className="relative w-[clamp(200px,13vw,280px)] shrink-0 overflow-hidden rounded-lg">
          <Poster
            src={ep.thumbnail}
            seed={ep.id ?? `${meta.id}-${ep.season}-${epNumber}`}
            ratio="landscape"
          />
          <EpisodePlayMark />
          {ep.season != null && <EpisodeNumber n={epNumber} />}
          {watched && <EpisodeWatched />}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <FitText as="h4" lines={2} data-no-translate className={`text-subtitle font-semibold text-ink ${untilArabic(ep.waiting)}`}>
            {ep.name || ep.title || formatAired(aired) || t("Episode {n}", { n: epNumber })}
          </FitText>
          <p className="text-body text-ink-subtle">
            {[ep.season != null ? episodeLabel(ep.season, epNumber) : null, formatAired(aired)]
              .filter(Boolean)
              .join("  ·  ")}
          </p>
        </div>
      </button>
      <EpisodeDownloadButton meta={meta} episode={playEpisode} />
    </div>
  );
}

function SeasonDropdown({
  seasons,
  active,
  onChange,
}: {
  seasons: number[];
  active: number;
  onChange: (n: number) => void;
}) {
  const t = useT();
  return (
    <SeasonMenu label={seasonLabel(t, active)} width={176}>
      {(close) => (
        <div className="min-h-0 overflow-y-auto py-1.5">
          {seasons.map((s) => (
            <button
              key={s}
              aria-current={s === active || undefined}
              onClick={() => {
                onChange(s);
                close();
              }}
              className={`flex w-full items-center px-4 py-2.5 text-start text-label transition-colors ${
                s === active ? "bg-ink/10 text-ink" : "text-ink-muted hover:bg-elevated/60 hover:text-ink"
              }`}
            >
              {seasonLabel(t, s)}
            </button>
          ))}
        </div>
      )}
    </SeasonMenu>
  );
}

function seasonLabel(t: Translator, n: number): string {
  if (n === 0) return t("Specials");
  if (n === -1) return t("Videos");
  return t("Season {n}", { n });
}

function formatAired(date: string | null | undefined): string | null {
  if (!date) return null;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  return formatDate(d, { month: "short", day: "numeric", year: "numeric" });
}
