import { useEffect, useMemo, useRef, useState } from "react";
import { HarborMark } from "@/components/icons/harbor-mark";
import { HarborWordmark } from "@/components/icons/harbor-wordmark";
import { Poster } from "@/components/poster";
import { topMovies, topSeries, type Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";

const SPLASH_DURATION_MS = 2600;

export function SplashStep({ onAdvance }: { onAdvance: () => void }) {
  const t = useT();
  const [posters, setPosters] = useState<string[]>([]);
  const [out, setOut] = useState(false);
  const advanced = useRef(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([topMovies(), topSeries()])
      .then(([m, s]) => {
        if (cancelled) return;
        const all: Meta[] = [...m, ...s];
        const urls = all
          .map((x) => x.poster)
          .filter((p): p is string => !!p);
        for (let i = urls.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [urls[i], urls[j]] = [urls[j], urls[i]];
        }
        setPosters(urls.slice(0, 60));
      })
      .catch(() => {});

    const fadeAt = window.setTimeout(() => setOut(true), SPLASH_DURATION_MS - 380);
    const advanceAt = window.setTimeout(() => {
      if (advanced.current) return;
      advanced.current = true;
      onAdvance();
    }, SPLASH_DURATION_MS);

    return () => {
      cancelled = true;
      clearTimeout(fadeAt);
      clearTimeout(advanceAt);
    };
  }, [onAdvance]);

  return (
    <div className={`absolute inset-0 overflow-hidden bg-canvas ${out ? "animate-splash-out" : ""}`}>
      <div className="absolute inset-0 flex gap-3 px-3">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((col) => (
          <PosterColumn key={col} idx={col} posters={posters} />
        ))}
      </div>
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.85) 55%, rgba(0,0,0,0.96) 100%)",
        }}
      />
      <div className="relative flex h-full flex-col items-center justify-center gap-3 text-center">
        <h1 className="animate-splash-title flex items-center gap-3 font-display text-[clamp(88px,9vw,200px)] font-bold leading-[1.3] tracking-tight text-ink">
          <HarborMark className="h-[1em] w-[1em] shrink-0" />
          <HarborWordmark />
        </h1>
        <p
          className="animate-splash-title text-heading text-ink-muted"
          style={{ animationDelay: "260ms" }}
        >
          {t("For watching things")}
        </p>
      </div>
    </div>
  );
}

const COLUMN_SPEEDS = [22, 32, 26, 38, 30];
const COLUMN_DELAYS = [-5, -14, -3, -19, -9];
const COLUMN_DIRS = ["up", "down", "up", "down", "up"] as const;

function PosterColumn({ idx, posters }: { idx: number; posters: string[] }) {
  const slice = useMemo(() => {
    const out: (string | null)[] = [];
    for (let i = 0; i < 8; i++) {
      const k = (idx * 8 + i) % Math.max(posters.length, 1);
      out.push(posters[k] ?? null);
    }
    return out;
  }, [idx, posters]);

  return (
    <div className="min-w-[132px] flex-1 overflow-hidden opacity-55">
      <div
        className="flex flex-col gap-3 will-change-transform"
        style={{
          animation: `splash-scroll-${COLUMN_DIRS[idx % 5]} ${COLUMN_SPEEDS[idx % 5]}s linear infinite`,
          animationDelay: `${COLUMN_DELAYS[idx % 5]}s`,
        }}
      >
        {[...slice, ...slice].map((url, i) => (
          <Poster key={i} src={url ?? undefined} seed={`splash-${idx}-${i}`} className="w-full" />
        ))}
      </div>
    </div>
  );
}
