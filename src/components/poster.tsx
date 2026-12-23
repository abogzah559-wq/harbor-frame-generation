import { useEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from "react";
import { usePicture } from "@/lib/image-cache/use-picture";
import { savedPoster, savePoster } from "@/lib/localized-posters";
import { needsImdbForPoster, needsTmdbForPoster, rpdbPoster } from "@/lib/providers/rpdb";
import {
  tmdbIdFromImdb,
  tmdbImdbId,
  useTmdbIdFromImdb,
  useTmdbImdbId,
} from "@/lib/providers/tmdb/tmdb-imdb-resolve";
import { useSettings, type Settings } from "@/lib/settings";
import { whenNear } from "@/lib/visibility";
import { externalToKitsu, kitsuToImdb, kitsuToTvdb } from "@/lib/providers/anime-mapping";
import { tmdbLocalizedPoster } from "@/lib/providers/tmdb/tmdb-images";
import { shouldLocalizePosters } from "@/lib/providers/tmdb/tmdb-image-lang";

type Ratio = "portrait" | "landscape" | "wide";

export function useLocalizedPoster(metaId: string): string | undefined {
  const { settings } = useSettings();
  const wanted = !!settings.tmdbKey && metaId.startsWith("tmdb:") && shouldLocalizePosters();
  const saved = wanted ? savedPoster(metaId) : null;
  const [found, setFound] = useState<{ id: string; url: string } | undefined>(undefined);
  const upToDate = !!saved?.fresh;
  useEffect(() => {
    if (!wanted || upToDate) return;
    let alive = true;
    void tmdbLocalizedPoster(settings.tmdbKey, metaId).then((url) => {
      if (!url) return;
      savePoster(metaId, url);
      if (alive) setFound({ id: metaId, url });
    });
    return () => {
      alive = false;
    };
  }, [metaId, settings.tmdbKey, wanted, upToDate]);
  if (!wanted) return undefined;
  return saved?.url ?? (found?.id === metaId ? found.url : undefined);
}

export function useRpdbAltId(
  rpdbKey: string,
  metaId: string,
  type?: "movie" | "series",
): { altId: string | undefined; pending: boolean } {
  const { settings } = useSettings();
  const wantImdb = needsImdbForPoster(rpdbKey, metaId);
  const wantTmdb = needsTmdbForPoster(rpdbKey, metaId);
  const imdb = useTmdbImdbId(wantImdb ? metaId : undefined);
  const tmdb = useTmdbIdFromImdb(wantTmdb ? metaId : undefined);
  useEffect(() => {
    if (wantImdb && settings.tmdbKey) void tmdbImdbId(settings.tmdbKey, metaId);
    if (wantTmdb && settings.tmdbKey) void tmdbIdFromImdb(settings.tmdbKey, metaId, type);
  }, [wantImdb, wantTmdb, settings.tmdbKey, metaId, type]);
  const pending =
    !!settings.tmdbKey && ((wantImdb && imdb === undefined) || (wantTmdb && tmdb === undefined));
  let altId: string | undefined;
  if (wantImdb && typeof imdb === "string" && imdb.startsWith("tt")) altId = imdb;
  else if (wantTmdb && typeof tmdb === "string") altId = tmdb;
  return { altId, pending };
}

function useAnimeRpdbIds(
  rpdbKey: string,
  metaId: string,
): { animeImdb?: string; animeTvdb?: string; animeTmdb?: string } {
  const { settings } = useSettings();
  const [animeImdb, setAnimeImdb] = useState<string>();
  const [animeTvdb, setAnimeTvdb] = useState<string>();
  const isAnime = /^(kitsu|mal|anilist|anidb):/.test(metaId);
  useEffect(() => {
    setAnimeImdb(undefined);
    setAnimeTvdb(undefined);
  }, [metaId]);
  useEffect(() => {
    if (!isAnime || (!rpdbKey && !settings.posterBaseUrl)) return;
    const m = metaId.match(/^(kitsu|mal|anilist|anidb):(\d+)/);
    if (!m) return;
    const source = m[1];
    const idNum = Number(m[2]);
    if (!Number.isFinite(idNum)) return;
    let cancelled = false;
    (async () => {
      let kitsuId: number | null = source === "kitsu" ? idNum : null;
      if (kitsuId == null) {
        const armSource = source === "mal" ? "myanimelist" : source;
        kitsuId = await externalToKitsu(armSource, idNum).catch(() => null);
      }
      if (cancelled || kitsuId == null) return;
      const [tt, tv] = await Promise.all([
        kitsuToImdb(kitsuId).catch(() => null),
        kitsuToTvdb(kitsuId).catch(() => null),
      ]);
      if (cancelled) return;
      if (tt) setAnimeImdb(tt);
      if (tv) setAnimeTvdb(String(tv));
    })();
    return () => {
      cancelled = true;
    };
  }, [metaId, isAnime, rpdbKey, settings.posterBaseUrl]);
  const animeTmdb = useTmdbIdFromImdb(animeImdb) ?? undefined;
  return { animeImdb, animeTvdb, animeTmdb };
}

export function usePosterChain(
  rpdbKey: string,
  metaId: string,
  metaPoster?: string,
  type?: "movie" | "series",
) {
  const { altId, pending } = useRpdbAltId(rpdbKey, metaId, type);
  const { animeImdb, animeTvdb, animeTmdb } = useAnimeRpdbIds(rpdbKey, metaId);
  const localized = useLocalizedPoster(metaId);
  const candidates = useMemo(() => {
    // Show the poster we already have while the better one is looked up,
    // instead of an empty card (rows used to fill in slowly, with gaps).
    if (pending) return localized || metaPoster ? [localized ?? metaPoster!] : [];
    const base = localized ?? metaPoster;
    const out: string[] = [];
    const seen = new Set<string>();
    for (const u of [
      animeImdb ? rpdbPoster(rpdbKey, animeImdb, base, animeTmdb) : undefined,
      animeTvdb ? rpdbPoster(rpdbKey, `tvdb:${animeTvdb}`, base) : undefined,
      rpdbPoster(rpdbKey, metaId, base, altId),
      localized,
      metaPoster,
    ]) {
      if (u && !seen.has(u)) {
        seen.add(u);
        out.push(u);
      }
    }
    return out;
  }, [rpdbKey, metaId, altId, metaPoster, animeImdb, animeTvdb, animeTmdb, localized, pending]);
  const sig = candidates.join("|");
  const failedRef = useRef<Set<string>>(new Set());
  const sigRef = useRef(sig);
  const [, bump] = useReducer((n: number) => n + 1, 0);
  if (sigRef.current !== sig) {
    sigRef.current = sig;
    failedRef.current = new Set();
  }
  const src = candidates.find((u) => !failedRef.current.has(u));
  return {
    src,
    onError: () => {
      if (src && !failedRef.current.has(src)) {
        failedRef.current.add(src);
        bump();
      }
    },
  };
}

// Height is reserved with an in-flow padding spacer (see render below) instead of
// relying solely on CSS `aspect-ratio`. Older WebView2/Chromium engines (≲124, e.g.
// the 123.x runtime shipped on debloated Windows builds) fail to size `aspect-ratio`
// grid items, collapsing every poster card to 0px height so artwork never shows.
// The padding-top hack works identically on every engine.
// https://github.com/harborstremio/harbor/issues/403
const ASPECT_PAD: Record<Ratio, string> = {
  portrait: "150%", // 3 / 2
  landscape: "56.25%", // 9 / 16
  wide: "43.75%", // 7 / 16
};

/** A picture that waits until it is near the screen (long grids). */
function useNear(el: React.RefObject<Element | null>, wait: boolean): boolean {
  const [near, setNear] = useState(!wait);
  useEffect(() => {
    if (near) return;
    if (!wait || !el.current) return setNear(true);
    return whenNear(el.current, () => setNear(true));
  }, [near, wait, el]);
  return near;
}

/** Settings › Poster › Load effect. */
const LOAD_EFFECT: Record<Settings["posterEffect"], (ready: boolean) => CSSProperties | undefined> = {
  blur: (ready) => ({
    opacity: ready ? 1 : 0,
    filter: ready ? "none" : "blur(14px)",
    transition: "opacity 200ms ease-out, filter 380ms ease-out",
  }),
  fade: (ready) => ({ opacity: ready ? 1 : 0, transition: "opacity 300ms ease-out" }),
  off: () => undefined,
};

export function Poster({
  src,
  seed,
  lowResImdb,
  ratio = "portrait",
  className = "",
  children,
  onError,
  lazy = false,
  fallbacks,
}: {
  src?: string;
  seed: string;
  /** IMDb id of the title: its Cinemeta poster stands in when nothing else loads */
  lowResImdb?: string;
  ratio?: Ratio;
  className?: string;
  children?: React.ReactNode;
  onError?: () => void;
  lazy?: boolean;
  fallbacks?: Array<string | null | undefined>;
}) {
  const { settings } = useSettings();
  const box = useRef<HTMLDivElement>(null);
  const near = useNear(box, lazy);
  const standIn =
    src && lowResImdb?.startsWith("tt") && ratio === "portrait"
      ? `https://images.metahub.space/poster/small/${lowResImdb}/img`
      : undefined;
  const { shown, onBroken } = usePicture([src, ...(fallbacks ?? []), standIn], {
    owner: seed,
    el: box,
    hold: !near,
    onFail: onError,
  });
  // The picture that is really painted stays underneath until its replacement is.
  const [painted, setPainted] = useState<{ seed: string; src: string } | null>(null);
  const under = painted?.seed === seed ? painted.src : undefined;
  const ready = !!shown && under === shown.src;

  return (
    <div
      ref={box}
      className={`harbor-poster your-card relative w-full overflow-hidden rounded-[var(--poster-radius,12px)] ${className}`}
      style={under ? undefined : { background: gradient(hash(seed) % 360) }}
    >
      <div aria-hidden style={{ paddingTop: ASPECT_PAD[ratio] }} />
      {under && !ready && (
        <img src={under} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
      )}
      {shown && (
        <img
          key={shown.src}
          src={shown.src}
          alt=""
          decoding="async"
          onLoad={() => setPainted({ seed, src: shown.src })}
          onError={onBroken}
          className="absolute inset-0 h-full w-full object-cover"
          style={shown.instant ? undefined : LOAD_EFFECT[settings.posterEffect](ready)}
        />
      )}
      {children}
    </div>
  );
}

export function posterPlate(seed: string): string {
  return gradient(hash(seed) % 360);
}

function gradient(hue: number) {
  const a = hue;
  const b = (hue + 140) % 360;
  const c = (hue + 60) % 360;
  return `
    radial-gradient(ellipse at 25% 30%, oklch(0.45 0.14 ${a}) 0%, transparent 55%),
    radial-gradient(ellipse at 75% 75%, oklch(0.32 0.10 ${b}) 0%, transparent 55%),
    linear-gradient(135deg, oklch(0.20 0.05 ${c}), oklch(0.10 0.02 ${b}))
  `;
}

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h << 5) - h + s.charCodeAt(i);
  return Math.abs(h);
}
