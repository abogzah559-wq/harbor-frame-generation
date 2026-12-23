import { memo, useEffect, useRef, useState } from "react";
import { useArabicMeta } from "@/lib/arabic-meta";
import { Check, Play, X } from "lucide-react";
import simklLogo from "@/assets/simkl.png";
import { meta as fetchMeta, narrowMediaType, type Meta } from "@/lib/cinemeta";
import { animeKitsuMeta, type AnimeKitsuVideo } from "@/lib/providers/anime-kitsu-addon";
import { tmdbLiteMeta } from "@/lib/providers/tmdb/tmdb-lite";
import { useContextMenu } from "@/lib/context-menu";
import { readCwArt, saveCwArt, type CwArt } from "@/lib/cw-saved";
import { useT } from "@/lib/i18n";
import { savePicture } from "@/lib/image-cache";
import { usePicture, useWidePicture } from "@/lib/image-cache/use-picture";
import { readSnapshot, useSnapshotVersion } from "@/lib/snapshots";
import { episodeFromVideoId, isAnimeCwItem, libraryMetaType, type LibraryItem } from "@/lib/stremio";
import { useHasNewEpisode } from "@/lib/new-episodes";
import { peekCachedLogo, resolveLogo } from "@/lib/logo";
import { Tooltip } from "@/views/detail/tooltip";
import { useProfiles } from "@/lib/profiles";
import { useSettings } from "@/lib/settings";
import { useView, type PlayEpisode } from "@/lib/view";
import { getWatchedBy } from "@/lib/watched-by";
import { playLocalAware } from "@/lib/local-library/playback";
import { localPlayerSrc } from "@/lib/local-library/player-src";
import { fetchSeasonEpisodes } from "@/lib/series-episodes";
import { whenNear } from "@/lib/visibility";
import { episodeLabel } from "@/lib/i18n/format";

/** A title seen for the first time is drawn once its picture and logo are known,
 *  or after this long with what the library says about it. */
const ART_WAIT_MS = 2500;
/** The logo appears together with the picture; it is not waited for longer. */
const LOGO_WAIT_MS = 1000;

type Props = {
  item: LibraryItem;
  watched?: boolean;
  onDismiss?: (item: LibraryItem) => void;
};

export const ContinueCard = memo(function ContinueCard({ item, watched = false, onDismiss }: Props) {
  const { openMeta, openPicker, openPlayer } = useView();
  const t = useT();
  const { settings, update } = useSettings();
  const { profiles, activeProfile } = useProfiles();
  const watcherId = getWatchedBy(item._id);
  const watcher = watcherId ? profiles.find((p) => p.id === watcherId) : null;
  const showWatcher = !!watcher && watcher.id !== activeProfile?.id;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const { open: openContextMenu } = useContextMenu();
  useSnapshotVersion();
  const newEpisode = useHasNewEpisode(item);
  const snapshot = readSnapshot(item._id);
  const isExternal = item.external === "simkl";
  const dur = item.state?.duration ?? 0;
  const off = item.state?.timeOffset ?? 0;
  const progress = dur > 0 ? Math.min(1, off / dur) : 0;
  const remaining = dur > 0 && !isExternal ? formatRemaining(t, dur - off) : "";
  const upNext = item.upNext === true;
  const kitsuThreeSeg =
    /^(kitsu|mal|anilist|anidb):/.test(item._id) &&
    (item.state?.video_id ?? "").split(":").length === 3;
  const ep =
    item.state?.season && item.state?.episode
      ? { season: item.state.season, episode: item.state.episode }
      : kitsuThreeSeg
        ? null
        : episodeFromVideoId(item.state?.video_id);
  const animeEp = kitsuThreeSeg
    ? Number((item.state?.video_id ?? "").split(":")[2])
    : isAnimeCwItem(item) && ep
      ? ep.episode
      : null;
  const sub =
    animeEp && Number.isFinite(animeEp) && animeEp > 0
      ? t("Episode {n}", { n: animeEp })
      : ep
        ? episodeLabel(ep.season, ep.episode)
        : "";
  const [hydratedMeta, setHydratedMeta] = useState<Meta | null>(null);
  const [kitsuVideo, setKitsuVideo] = useState<AnimeKitsuVideo | null>(null);
  const [epTitle, setEpTitle] = useState<string | null>(null);
  const cardRef = useRef<HTMLButtonElement>(null);

  // The artwork is chosen once and stays while the card is on screen; what the
  // network finds later is saved for the next time.
  const [chosen, setChosen] = useState<{ id: string; art: CwArt } | null>(() => {
    const saved = readCwArt(item._id);
    return saved?.background ? { id: item._id, art: saved } : null;
  });
  const art = chosen?.id === item._id ? chosen.art : null;
  const thumb = upNext ? undefined : (snapshot ?? undefined);
  const [badThumb, setBadThumb] = useState<string | null>(null);
  const useThumb = !!thumb && thumb !== badThumb;
  const { shown: picture, onBroken } = useWidePicture(
    [art?.background, item.background].map((u) => downscaleTmdb(u)),
    downscaleTmdb(item.poster),
    { owner: item._id, el: cardRef, hold: !art || useThumb, steady: true },
  );
  const [noLogo, setNoLogo] = useState(false);
  const { shown: logo, onBroken: onBrokenLogo } = usePicture([art?.logo], {
    owner: `${item._id}|${art?.logo ?? ""}`,
    hold: !art,
    onFail: () => setNoLogo(true),
  });
  const src = !art ? undefined : useThumb ? thumb : picture?.src;
  const [drawn, setDrawn] = useState<{ picture?: string; logo?: string }>({});
  const pictureReady = !!src && drawn.picture === src;
  const complete = pictureReady && (!art?.logo || noLogo || (!!logo && drawn.logo === logo.src));
  const [revealed, setRevealed] = useState<string | null>(null);
  const isRevealed = revealed === item._id;
  useEffect(() => {
    if (isRevealed || !pictureReady) return;
    if (complete) return setRevealed(item._id);
    const timer = window.setTimeout(() => setRevealed(item._id), LOGO_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [isRevealed, pictureReady, complete, item._id]);

  useEffect(() => {
    setHydratedMeta(null);
    setKitsuVideo(null);
    const saved = readCwArt(item._id);
    setChosen((prev) => (prev?.id === item._id ? prev : saved?.background ? { id: item._id, art: saved } : null));
    const el = cardRef.current;
    if (!el) return;
    let cancelled = false;
    let timer = 0;
    const choose = (found: CwArt) =>
      setChosen((prev) => (prev?.id === item._id ? prev : { id: item._id, art: found }));
    /** Everything about the title is known: draw it if it is not drawn yet, and
     *  keep it, with its pictures, for the next start. */
    const settle = (found: { background?: string; logo?: string; name?: string }) => {
      if (cancelled) return;
      window.clearTimeout(timer);
      const next: CwArt = { ...found, background: downscaleTmdb(found.background) };
      saveCwArt(item._id, next);
      choose(next);
      for (const url of [next.background, next.logo]) if (url) void savePicture(url);
    };
    const unknown = () => {
      if (!cancelled) choose({});
    };
    const start = () => {
      timer = window.setTimeout(unknown, ART_WAIT_MS);
      if (/^(kitsu|mal|anilist|anidb):/.test(item._id)) {
        animeKitsuMeta(item._id)
          .then((m) => {
            if (cancelled || !m) return unknown();
            const name = m.name?.trim() ? m.name : item.name;
            setHydratedMeta({
              id: item._id,
              type: libraryMetaType(item.type),
              name,
              poster: m.poster,
              background: m.background,
              logo: m.logo,
            });
            settle({ background: m.background || item.background || m.poster || undefined, logo: m.logo, name });
            if (kitsuThreeSeg) {
              const vid =
                m.videos.find((v) => v.id === item.state?.video_id) ??
                m.videos.find((v) => v.episode === animeEp);
              if (vid) setKitsuVideo(vid);
            }
          })
          .catch(unknown);
        return;
      }
      if (item._id.startsWith("tmdb:")) {
        tmdbLiteMeta(settingsRef.current.tmdbKey, item._id)
          .then((m) => {
            if (cancelled || !m) return unknown();
            const name = m.name?.trim() ? m.name : item.name;
            setHydratedMeta({
              id: item._id,
              type: libraryMetaType(item.type),
              name,
              poster: m.poster ?? item.poster,
              background: m.background ?? item.background,
            });
            settle({ background: m.background || item.background || m.poster || undefined, name });
          })
          .catch(unknown);
        return;
      }
      const looksEpisodic = item.type === "movie" && episodeFromVideoId(item.state?.video_id);
      fetchMeta(looksEpisodic ? "series" : narrowMediaType(item.type), item._id)
        .then((full) => {
          if (cancelled || !full) return unknown();
          setHydratedMeta(full);
          const found = { background: full.background || item.background || full.poster || undefined, name: full.name };
          // Cinemeta's logo is English-only; resolveLogo honours the artwork
          // language preference and falls back to it when nothing else exists.
          const key = settingsRef.current.tmdbKey;
          const cachedLogo = peekCachedLogo(key, full);
          if (cachedLogo) return settle({ ...found, logo: cachedLogo });
          return resolveLogo(key, full)
            .catch(() => undefined)
            .then((logo) => settle({ ...found, logo }));
        })
        .catch(unknown);
    };
    const stop = whenNear(el, start, "300px");
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stop();
    };
  }, [item._id, item.type, item.state?.video_id]);

  useEffect(() => {
    const known = readCwArt(item._id)?.episode;
    setEpTitle(ep && known?.season === ep.season && known.episode === ep.episode ? known.title : null);
    if (!ep || kitsuThreeSeg) return;
    if (/^(kitsu|mal|anilist|anidb):/.test(item._id)) return;
    let cancelled = false;
    const epMeta: Meta = { id: item._id, type: "series", name: item.name };
    fetchSeasonEpisodes(epMeta, ep.season, { tmdbKey: settingsRef.current.tmdbKey })
      .then((eps) => {
        if (cancelled) return;
        const found = eps.find((e) => e.episode === ep.episode);
        if (!found?.name) return;
        setEpTitle(found.name);
        saveCwArt(item._id, { episode: { ...ep, title: found.name } });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item._id, ep?.season, ep?.episode, kitsuThreeSeg]);

  const episodeTitle = epTitle ?? kitsuVideo?.title ?? null;

  const meta: Meta = hydratedMeta
    ? { ...hydratedMeta, id: item._id, type: libraryMetaType(item.type) }
    : {
        id: item._id,
        type: libraryMetaType(item.type),
        name: item.name,
        poster: item.poster,
        background: item.background,
      };
  // The card's title in Arabic (name only; no story is needed here).
  const arTitle = useArabicMeta({ ...meta, name: hydratedMeta?.name?.trim() || art?.name || item.name, description: undefined }).name;

  const onClick = () => {
    openMeta(meta, ep ? { episodeHint: ep } : undefined);
  };

  const onPlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    let episode: PlayEpisode | undefined = item.type === "series" && ep ? ep : undefined;
    if (!episode && kitsuThreeSeg) {
      if (kitsuVideo) {
        episode = {
          season: kitsuVideo.season || 1,
          episode: kitsuVideo.episode,
          name: kitsuVideo.title,
          still: kitsuVideo.thumbnail,
          overview: kitsuVideo.overview,
          kitsuStreamId: kitsuVideo.id,
          imdbId: kitsuVideo.imdb_id,
          imdbSeason: kitsuVideo.imdbSeason,
          imdbEpisode: kitsuVideo.imdbEpisode,
        };
      } else {
        const epNum = Number((item.state?.video_id ?? "").split(":")[2]);
        if (Number.isFinite(epNum) && epNum > 0) episode = { season: 1, episode: epNum };
      }
    }
    playLocalAware({
      meta,
      episode: episode ?? null,
      mode: settings.localPlaybackMode,
      source: "manual",
      resumeId: meta.id,
      playStream: () => openPicker(meta, episode, { autoPlay: settings.instantPlay, resume: true }),
      playLocal: (entry, o) => {
        const s = localPlayerSrc(entry);
        openPlayer({
          ...s,
          meta: {
            ...s.meta,
            id: meta.id,
            poster: meta.poster ?? s.meta.poster,
            background: meta.background,
          },
          startFromZero: o?.fromStart,
        });
      },
      setMode: (m) => update({ localPlaybackMode: m }),
    });
  };

  return (
    <div className="group relative w-full min-w-0">
      <button
        ref={cardRef}
        onClick={onClick}
        onContextMenu={(e) => openContextMenu(e, { kind: "meta", meta })}
        className="flex w-full min-w-0 flex-col gap-2.5 text-start"
      >
      <div className="harbor-lift relative w-full [--card-radius:var(--radius-xl)]">
      <div className="harbor-poster relative aspect-[16/9] overflow-hidden rounded-xl bg-elevated shadow-[0_2px_8px_-2px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.06)]">
        <div className="absolute inset-0 bg-gradient-to-br from-raised via-elevated to-surface" />
        {src && (
          <img
            src={src}
            alt=""
            decoding="sync"
            onLoad={() => setDrawn((d) => ({ ...d, picture: src }))}
            onError={() => (useThumb ? setBadThumb(thumb ?? null) : onBroken())}
            className="absolute inset-0 h-full w-full object-cover brightness-95"
            style={{ opacity: isRevealed ? 1 : 0 }}
          />
        )}
        <div className="absolute inset-0 shadow-[inset_0_0_100px_rgba(0,0,0,0.45)]" />
        {watched && (
          <span
            className="absolute start-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-400/22 text-emerald-200 ring-1 ring-emerald-400/40 backdrop-blur-sm"
            title={t("Watched on Trakt")}
          >
            <Check size={12} strokeWidth={3} />
          </span>
        )}
        {newEpisode > 0 && (
          <span className={`absolute top-2 ${watched ? "start-10" : "start-2"}`}>
            <Tooltip
              label={
                newEpisode === 1
                  ? t("1 new episode since you last watched")
                  : t("{n} new episodes since you last watched", { n: newEpisode })
              }
              side="bottom"
            >
              <span className="flex h-6 items-center rounded-full bg-accent/90 px-2 text-[10px] font-bold tracking-[0.1em] text-canvas">
                +{newEpisode}
              </span>
            </Tooltip>
          </span>
        )}
        {logo && (
          <div
            className="pointer-events-none absolute inset-0 flex items-center justify-center px-6"
            style={{ opacity: isRevealed ? 1 : 0 }}
          >
            <img
              src={logo.src}
              alt=""
              decoding="sync"
              onLoad={() => setDrawn((d) => ({ ...d, logo: logo.src }))}
              onError={onBrokenLogo}
              className="max-h-[55%] w-auto max-w-[78%] object-contain opacity-80 transition-opacity duration-[220ms] ease-[cubic-bezier(0.22,0.61,0.36,1)] group-hover:opacity-25"
            />
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-canvas/80 to-transparent" />
        {(sub || remaining || isExternal || upNext || episodeTitle) && (
          <div className="absolute bottom-2 start-2 flex max-w-[calc(100%-16px)] items-center gap-1.5 rounded-md bg-canvas/95 px-2 py-1 text-[11px]">
            {isExternal ? (
              <img src={simklLogo} alt="" className="h-3.5 w-3.5 shrink-0 rounded-sm" title={t("Paused on Simkl")} />
            ) : (
              <Play size={11} fill="currentColor" className="shrink-0 text-ink" />
            )}
            {sub && <span className="shrink-0 font-medium text-ink">{sub}</span>}
            {upNext ? (
              <>
                {sub && <span className="shrink-0 text-ink-subtle">·</span>}
                <span className="shrink-0 font-medium text-accent">{t("Up Next")}</span>
              </>
            ) : episodeTitle ? (
              <>
                {sub && <span className="shrink-0 text-ink-subtle">·</span>}
                <span data-no-translate className="min-w-0 truncate text-ink-muted">{episodeTitle}</span>
              </>
            ) : (
              remaining && (
                <>
                  {sub && <span className="shrink-0 text-ink-subtle">·</span>}
                  <span className="shrink-0 text-ink-muted">{remaining}</span>
                </>
              )
            )}
          </div>
        )}
        {showWatcher && watcher && (
          <div
            className="absolute bottom-2.5 end-2 z-[1]"
            title={t("Watched by {name}", { name: watcher.name })}
          >
            <span
              className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-elevated text-[11px] font-bold text-white"
              style={{ boxShadow: `0 0 0 2px ${watcher.color}, 0 2px 8px rgba(0,0,0,0.5)` }}
            >
              {watcher.avatar ? (
                <img src={watcher.avatar} alt="" className="h-full w-full object-cover" draggable={false} />
              ) : (
                (watcher.name.trim()[0]?.toUpperCase() ?? "?")
              )}
            </span>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-canvas/40">
          <div className="h-full bg-accent" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>
      </div>
      <p data-no-translate className="truncate text-[13px] font-medium text-ink">
        {arTitle}
      </p>
      </button>
      <div className="harbor-lift-along pointer-events-none absolute inset-x-0 top-0 z-10 flex aspect-[16/9] items-center justify-center opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
        <button
          type="button"
          onClick={onPlay}
          aria-label={t("Play")}
          title={t("Play")}
          className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-canvas ring-1 ring-white/15 shadow-[0_10px_28px_-8px_rgba(0,0,0,0.6)] transition-transform duration-150 hover:scale-[1.06]"
        >
          <Play size={22} fill="currentColor" className="ml-0.5 text-ink" />
        </button>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDismiss(item);
          }}
          aria-label={t("Remove from Continue Watching")}
          className="harbor-lift-along group/x absolute end-0.5 top-0.5 z-10 flex h-11 w-11 items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-canvas/85 text-ink-muted ring-1 ring-white/12 backdrop-blur-sm transition-colors group-hover/x:bg-canvas group-hover/x:text-ink">
            <X size={20} strokeWidth={2.4} />
          </span>
        </button>
      )}
    </div>
  );
});

function downscaleTmdb(url?: string): string | undefined {
  if (!url) return url;
  return url.replace(/\/t\/p\/(original|w1280|w780|w500)\//, "/t/p/w300/");
}

function formatRemaining(t: (key: string, vars?: Record<string, string | number>) => string, ms: number) {
  const minutes = Math.max(0, Math.round(ms / 60000));
  if (minutes < 60) return t("{m}m left", { m: minutes });
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? t("{h}h left", { h }) : t("{h}h {m}m left", { h, m });
}
