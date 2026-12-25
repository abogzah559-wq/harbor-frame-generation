import { Dices } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PictureImg } from "@/components/picture";
import { usePosterChain } from "@/components/poster";
import { useCardPoster } from "@/lib/anime-art";
import { topMovies, type Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import { runtimeMinutes } from "@/lib/i18n/format";
import { tmdbDiscover } from "@/lib/providers/tmdb";
import { randomTitle } from "@/lib/random-title";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** How long the viewer has, in minutes; 0: as long as it takes. */
const TIMES = [
  { most: 0, label: "Any length" },
  { most: 95, label: "An hour and a half" },
  { most: 125, label: "Two hours" },
];

/** Films people liked that are not longer than `most` minutes. */
function filmsWithin(most: number, tmdbKey: string): (page: number) => Promise<Meta[]> {
  if (!tmdbKey) return async (page) => (await topMovies(undefined, (page - 1) * 100)).filter((m) => runtimeMinutes(m.runtime) > 0 && runtimeMinutes(m.runtime) <= most);
  return (page) =>
    tmdbDiscover(tmdbKey, "movie", {
      "with_runtime.gte": "60",
      "with_runtime.lte": String(most),
      "vote_average.gte": "6.5",
      "vote_count.gte": "400",
      sort_by: "popularity.desc",
      page: String(page),
    });
}

/** The row that picks for the viewer: anything, or a film that is over in time. */
export function SurpriseMe({ pool }: { pool: Meta[] }) {
  const t = useT();
  const { settings } = useSettings();
  const { openMeta } = useView();
  const [tiles, setTiles] = useState<Meta[]>([]);
  const [most, setMost] = useState(0);
  const [asking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (tiles.length === 0 && pool.length > 0) setTiles(shuffle(pool).slice(0, 18));
  }, [pool, tiles.length]);

  const surprise = async () => {
    if (asking) return;
    setAsking(true);
    const pick = await randomTitle([most ? filmsWithin(most, settings.tmdbKey) : async () => pool]).catch(() => null);
    setAsking(false);
    // The viewer may have gone on by themselves meanwhile.
    if (!pick || !button.current?.checkVisibility()) return;
    if (pool.length > 0) setTiles(shuffle(pool).slice(0, 18));
    openMeta(pick);
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 className="section-title">{t("Can't decide?")}</h2>
        <div role="radiogroup" aria-label={t("How long do you have?")} className="flex flex-wrap items-center gap-2">
          <span aria-hidden className="text-label text-ink-muted">{t("How long do you have?")}</span>
          {TIMES.map((time) => (
            <button key={time.most} type="button" role="radio" aria-checked={most === time.most} onClick={() => setMost(time.most)} className={`chip ${most === time.most ? "chip-on" : ""}`}>
              {t(time.label)}
            </button>
          ))}
        </div>
      </div>
      <button
        ref={button}
        type="button"
        onClick={surprise}
        aria-busy={asking}
        className="group relative flex min-h-[104px] flex-1 items-center overflow-hidden rounded-xl border border-edge-soft"
      >
        <div className="absolute inset-0 flex">
          {tiles.map((m, i) => (
            <SurpriseTile key={`${m.id}-${i}`} meta={m} />
          ))}
        </div>
        <div className="absolute inset-0 bg-gradient-to-l from-canvas from-15% via-canvas/80 to-canvas/10 ltr:bg-gradient-to-r" />
        <div className="relative flex items-center gap-4 px-6">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink text-canvas shadow-[0_6px_18px_-6px_rgba(0,0,0,0.6)] transition-transform duration-300 group-hover:rotate-[18deg] group-active:scale-90">
            <Dices size={24} strokeWidth={2.2} className={asking ? "animate-spin" : ""} />
          </span>
          <span className="flex flex-col gap-1.5 text-start leading-tight">
            <span className="text-subtitle font-bold text-ink">{t("Surprise me")}</span>
            <span className="text-body text-ink-muted">{t(most ? "A film that is over in time" : "Pick a random title")}</span>
          </span>
        </div>
      </button>
    </div>
  );
}

function SurpriseTile({ meta }: { meta: Meta }) {
  const { settings } = useSettings();
  const poster = usePosterChain(settings.rpdbKey, meta.id, meta.poster, meta.type === "series" ? "series" : "movie");
  const { src: own } = useCardPoster(meta.id, poster.src);
  return (
    <PictureImg
      src={own}
      spare={own === null ? null : poster.src}
      onFail={poster.onError}
      className="h-full min-w-0 flex-1 object-cover transition-transform duration-700 group-hover:scale-[1.04]"
    />
  );
}
