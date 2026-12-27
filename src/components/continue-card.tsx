import { isAnimeEpisode, isAnimeId } from "@/lib/anime-id";
import { titleBackdrop, useTitleArt } from "@/lib/anime-art";
import { useArabicEpisode } from "@/lib/arabic-text";
import { memo, useEffect, useRef, useState } from "react";
import { hasArabic, useArabicMeta } from "@/lib/arabic-meta";
import { Check, Play, X } from "lucide-react";
import simklLogo from "@/assets/simkl.png";
import { meta as fetchMeta, narrowMediaType, type Meta } from "@/lib/cinemeta";
import { animeKitsuMeta, type AnimeKitsuVideo } from "@/lib/providers/anime-kitsu-addon";
import { tmdbLiteMeta } from "@/lib/providers/tmdb/tmdb-lite";
import { useContextMenu } from "@/lib/context-menu";
import { readCwArt, saveCwArt, type CwArt } from "@/lib/cw-saved";
import { useT } from "@/lib/i18n";
import { savePicture } from "@/lib/image-cache";
import { tileSized } from "@/lib/image-cache/tmdb-size";
import { useWidePicture } from "@/lib/image-cache/use-picture";
import { readSnapshot, useSnapshotVersion } from "@/lib/snapshots";
import { episodeFromVideoId, isAnimeCwItem, libraryMetaType, type LibraryItem } from "@/lib/stremio";
import { useHasNewEpisode } from "@/lib/new-episodes";
import { Tooltip } from "@/views/detail/tooltip";
import { useProfiles } from "@/lib/profiles";
import { useSettings } from "@/lib/settings";
import { useElapsed } from "@/lib/use-elapsed";
import { useView, type PlayEpisode } from "@/lib/view";
import { getWatchedBy } from "@/lib/watched-by";
import { playLocalAware } from "@/lib/local-library/playback";
import { localPlayerSrc } from "@/lib/local-library/player-src";
import { fetchSeasonEpisodes } from "@/lib/series-episodes";
import { whenNear } from "@/lib/visibility";
import { episodeLabel } from "@/lib/i18n/format";
import { cardEnter, cardLeave } from "@/lib/title-ahead";
import { FitText } from "./fit-text";
import { PosterBackdrop } from "./poster-backdrop";

/** A title seen for the first time is drawn once its picture is known, or after
 *  this long with what the library says about it. */
const ART_WAIT_MS = 2500;
/** The first time a title is seen its Arabic name is on the way; the other name
 *  is not shown before this long. */
const NAME_WAIT_MS = 700;
/** The text always stands on this, whatever the picture is: dark enough for
 *  white letters on a white picture. */
const SHADE = "linear-gradient(to top, rgb(5 6 9 / 0.94), rgb(5 6 9 / 0.86) 34%, rgb(5 6 9 / 0.76) 62%, rgb(5 6 9 / 0.42) 82%, transparent)";

type Props = {
  item: LibraryItem;
  watched?: boolean;
  onDismiss?: (item: LibraryItem) => void;
};

/** What the card looked like, when that is enough to draw it. */
function savedArt(id: string): { id: string; art: CwArt } | null {
  const art = readCwArt(id);
  return art && (art.background || isAnimeId(id)) ? { id, art } : null;
}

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
  const kitsuThreeSeg = isAnimeEpisode(item._id, item.state?.video_id ?? "");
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
  const [chosen, setChosen] = useState(() => savedArt(item._id));
  const art = chosen?.id === item._id ? chosen.art : null;
  const anime = isAnimeId(item._id);
  // An anime's picture is the one on its page, whatever the library says.
  const own = useTitleArt({ id: item._id, poster: item.poster, background: art?.background });
  // One that is too small for a page is large enough here.
  const wide = [own.backdrop ?? own.part?.url, anime ? undefined : item.background].map((u) => u && tileSized(u));
  const ready = anime ? own.settled : !!art;
  const thumb = upNext ? undefined : (snapshot ?? undefined);
  const [badThumb, setBadThumb] = useState<string | null>(null);
  const useThumb = !!thumb && thumb !== badThumb;
  const { shown: picture, onBroken } = useWidePicture(
    wide,
    anime ? undefined : item.poster && tileSized(item.poster),
    { owner: item._id, el: cardRef, hold: !ready || useThumb, steady: true },
  );
  const src = !ready ? undefined : useThumb ? thumb : picture?.src;
  const instant = useThumb || !!picture?.instant;
  // Its address can be known and the picture still not to be had.
  const pictureLate = useElapsed(anime && ready && !src, 1200);

  useEffect(() => {
    setHydratedMeta(null);
    setKitsuVideo(null);
    setChosen((prev) => (prev?.id === item._id ? prev : savedArt(item._id)));
    const el = cardRef.current;
    if (!el) return;
    let cancelled = false;
    let timer = 0;
    const choose = (found: CwArt) =>
      setChosen((prev) => (prev?.id === item._id ? prev : { id: item._id, art: found }));
    /** Everything about the title is known: draw it if it is not drawn yet, and
     *  keep it, with its pictures, for the next start. */
    const settle = (found: CwArt) => {
      if (cancelled) return;
      window.clearTimeout(timer);
      saveCwArt(item._id, found);
      choose(found);
      if (found.background) void savePicture(tileSized(found.background));
    };
    const unknown = () => {
      if (!cancelled) choose({});
    };
    const start = () => {
      timer = window.setTimeout(unknown, ART_WAIT_MS);
      if (anime) {
        const wide = titleBackdrop(meta, true);
        animeKitsuMeta(item._id)
          .then(async (m) => {
            if (cancelled || !m) return unknown();
            const name = m.name?.trim() ? m.name : item.name;
            const known = { id: item._id, type: libraryMetaType(item.type), name, poster: m.poster };
            setHydratedMeta(known);
            if (kitsuThreeSeg) {
              const vid =
                m.videos.find((v) => v.id === item.state?.video_id) ??
                m.videos.find((v) => v.episode === animeEp);
              if (vid) setKitsuVideo(vid);
            }
            const background = await wide;
            if (cancelled) return;
            setHydratedMeta({ ...known, background });
            settle({ background, name });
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
          settle({ background: full.background || item.background || full.poster || undefined, name: full.name });
        })
        .catch(unknown);
    };
    const stop = whenNear(el, start);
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
    if (anime) return;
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

  const { name: episodeTitle, waiting } = useArabicEpisode({ name: epTitle ?? kitsuVideo?.title ?? "" });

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
  const name = useArabicMeta({ ...meta, name: hydratedMeta?.name?.trim() || art?.name || item.name, description: undefined }).name;

  const named = hasArabic(name);
  const nameIsLate = useElapsed(!named, NAME_WAIT_MS);
  const detail = [sub, upNext ? t("Up Next") : waiting ? null : episodeTitle || remaining].filter(Boolean).join(" · ");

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
        onPointerEnter={() => cardEnter(meta)}
        onPointerLeave={cardLeave}
        onFocus={() => cardEnter(meta)}
        onBlur={cardLeave}
        onContextMenu={(e) => openContextMenu(e, { kind: "meta", meta })}
        className="block w-full min-w-0 text-start"
      >
        <div className="harbor-lift relative w-full [--card-radius:var(--radius-xl)]">
          <div className="harbor-poster relative aspect-[16/9] overflow-hidden rounded-xl bg-elevated shadow-[0_2px_8px_-2px_rgba(0,0,0,0.4)]">
            {anime && ready && !src && (!wide[0] || pictureLate) && <PosterBackdrop owner={item._id} poster={own.card} />}
            {src && (
              <img
                key={src}
                src={src}
                alt=""
                decoding="sync"
                onError={() => (useThumb ? setBadThumb(thumb ?? null) : onBroken())}
                className={`absolute inset-0 h-full w-full object-cover ${instant ? "" : "picture-fade"}`}
              />
            )}
            {watched && (
              <span
                className="absolute start-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-950/80 text-emerald-200 ring-1 ring-emerald-400/40"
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
                  <span className="flex h-6 items-center rounded-full bg-accent/90 px-2 text-micro font-bold text-canvas">
                    +{newEpisode}
                  </span>
                </Tooltip>
              </span>
            )}
            <div
              data-card-text
              className={`absolute inset-x-0 bottom-0 flex flex-col gap-1 px-4 pb-4 pt-10 text-white ${showWatcher ? "pe-14" : ""}`}
              style={{ background: SHADE }}
            >
              <FitText as="p" data-no-translate lines={2} min={0.8} className="text-heading font-bold leading-[1.35]">
                {named || nameIsLate ? name : "\u00a0"}
              </FitText>
              {(detail || isExternal) && (
                <div className="flex min-w-0 items-center gap-2 text-label leading-[1.4]">
                  {isExternal ? (
                    <img src={simklLogo} alt="" className="h-4 w-4 shrink-0 rounded-sm" title={t("Paused on Simkl")} />
                  ) : (
                    <Play size={12} fill="currentColor" className="shrink-0" />
                  )}
                  <FitText data-no-translate min={0.85} className="min-w-0 flex-1 font-medium">
                    {detail}
                  </FitText>
                </div>
              )}
            </div>
            {showWatcher && watcher && (
              <div className="absolute bottom-4 end-4 z-[1]" title={t("Watched by {name}", { name: watcher.name })}>
                <span
                  className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-elevated text-caption font-bold text-white"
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
            {progress > 0 && (
              <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                <div className="h-full bg-accent" style={{ width: `${progress * 100}%` }} />
              </div>
            )}
          </div>
        </div>
      </button>
      <div className="harbor-lift-along pointer-events-none absolute inset-x-0 top-0 z-10 flex aspect-[16/9] items-center justify-center pb-10 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
        <button
          type="button"
          onClick={onPlay}
          onContextMenu={(e) => openContextMenu(e, { kind: "meta", meta })}
          aria-label={t("Play")}
          title={t("Play")}
          className="btn btn-lg btn-icon pointer-events-auto"
        >
          <Play size={22} fill="currentColor" className="ms-0.5 text-ink" />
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
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-canvas/85 text-ink-muted ring-1 ring-white/12 transition-colors group-hover/x:bg-canvas group-hover/x:text-ink">
            <X size={20} strokeWidth={2.4} />
          </span>
        </button>
      )}
    </div>
  );
});

function formatRemaining(t: (key: string, vars?: Record<string, string | number>) => string, ms: number) {
  const minutes = Math.max(0, Math.round(ms / 60000));
  if (minutes < 60) return t("{m}m left", { m: minutes });
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? t("{h}h left", { h }) : t("{h}h {m}m left", { h, m });
}
