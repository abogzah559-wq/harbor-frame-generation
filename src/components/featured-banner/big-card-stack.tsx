import { ChevronLeft, ChevronRight, Info } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Meta } from "@/lib/cinemeta";
import { Kashida } from "@/components/kashida";
import { useT } from "@/lib/i18n";
import { peekCachedLogo, resolveLogo } from "@/lib/logo";
import { useTmdbImdbId } from "@/lib/providers/tmdb";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { MetaAwardsCorner } from "../meta-awards-corner";
import { ThumbsDock } from "./thumbs-dock";
import { FADE_MS, upsizeTmdb } from "./types";

type LogoMap = Record<string, string | null>;

function seedLogos(tmdbKey: string, items: Meta[]): LogoMap {
  const seed: LogoMap = {};
  for (const m of items) {
    const v = peekCachedLogo(tmdbKey, m);
    if (v !== undefined) seed[m.id] = v;
  }
  return seed;
}

export function BigCardStack({
  items,
  active,
  onPrev,
  onNext,
}: {
  items: Meta[];
  active: number;
  onPrev?: () => void;
  onNext?: () => void;
}) {
  const { settings } = useSettings();
  const { openMeta } = useView();
  const t = useT();
  const current = items[active] ?? items[0];
  const resolvedImdb = useTmdbImdbId(current.id);
  const [logos, setLogos] = useState<LogoMap>(() => seedLogos(settings.tmdbKey, items));
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; pointerId: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const indices = new Set<number>();
    for (let i = -2; i <= 2; i++) {
      indices.add(((active + i) % items.length + items.length) % items.length);
    }
    const pending = items.filter((m, i) => indices.has(i) && !(m.id in logos));
    if (pending.length === 0) return;
    Promise.all(
      pending.map(async (m) => {
        const url = await resolveLogo(settings.tmdbKey, m).catch(() => undefined);
        return [m.id, url ?? null] as const;
      }),
    ).then((entries) => {
      if (cancelled) return;
      setLogos((prev) => {
        let changed = false;
        const next: LogoMap = { ...prev };
        for (const [id, val] of entries) {
          if (!(id in next)) {
            next[id] = val;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [items, settings.tmdbKey, logos, active]);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (e.target instanceof Element && e.target.closest("button, a, [data-no-drag]")) return;
    dragRef.current = { x: e.clientX, pointerId: e.pointerId, moved: false };
    setDragging(true);
  }, []);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 6) d.moved = true;
  }, []);

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== e.pointerId) return;
      const dx = e.clientX - d.x;
      const moved = d.moved;
      dragRef.current = null;
      setDragging(false);
      if (moved) {
        if (dx < -40) onNext?.();
        else if (dx > 40) onPrev?.();
      } else if (!moved) {
        openMeta({ ...current, logo: logos[current.id] ?? current.logo });
      }
    },
    [current, onNext, onPrev, openMeta, logos],
  );

  const handlePointerCancel = useCallback(() => {
    dragRef.current = null;
    setDragging(false);
  }, []);

  const logo = logos[current.id] ?? undefined;

  return (
    <div
      ref={containerRef}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key ===" ") {
          e.preventDefault();
          openMeta({ ...current, logo: logos[current.id] ?? current.logo });
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          onPrev?.();
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          onNext?.();
        }
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      className={`group relative block h-full min-h-[clamp(420px,54vh,660px)] w-full min-w-0 overflow-hidden rounded-xl bg-canvas text-start ${
        dragging ? "cursor-grabbing select-none" : "cursor-pointer"
      }`}
      style={{ isolation: "isolate", touchAction: "pan-y" }}
    >
      {items.map((m, i) => {
        const distance = Math.min(
          Math.abs(i - active),
          Math.abs(i - active + items.length),
          Math.abs(i - active - items.length),
        );
        const shouldMount = distance <= 1;
        const src = upsizeTmdb(m.background ?? m.poster);
        return (
          <div
            key={m.id}
            aria-hidden={i !== active}
            className="absolute inset-0"
            style={{
              opacity: i === active ? 1 : 0,
              transition: `opacity ${FADE_MS}ms cubic-bezier(0.32, 0.72, 0.24, 1)`,
            }}
          >
            {src && shouldMount && (
              <img
                src={src}
                alt=""
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}
          </div>
        );
      })}
      {/* The picture's own edge: a hairline, so a dark picture still ends somewhere. */}
      <div aria-hidden className="absolute inset-0 rounded-xl bg-gradient-to-t from-canvas via-canvas/35 via-35% to-transparent to-70% shadow-[inset_0_0_0_1px_var(--color-edge-soft)]" />
      <div className="absolute start-8 end-44 bottom-7 flex flex-col">
        <span className="text-field font-medium text-ink-muted">{t("Featured")}</span>
        <TitlePlate title={current.name} logo={logo} />
        <div className="mt-2 flex items-center gap-3 text-field font-medium text-ink">
          {current.releaseInfo && <span>{current.releaseInfo}</span>}
          {current.genres && current.genres.length > 0 && (
            <span className="text-ink-muted">{current.genres.slice(0, 2).map((g) => t(g)).join(" · ")}</span>
          )}
        </div>
        {/* The whole picture is the button; this shows it. */}
        <span className="btn btn-primary mt-5 self-start">
          <Info size={16} strokeWidth={2} />
          {t("More info")}
        </span>
      </div>
      <div className="pointer-events-none absolute end-8 top-7 z-10">
        <MetaAwardsCorner meta={current} imdbId={resolvedImdb} />
      </div>
      {onPrev && items.length > 1 && (
        <button
          type="button"
          data-no-drag
          aria-label={t("Previous")}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onPrev();
          }}
          style={{ position: "absolute", insetInlineStart: 12, top: "38%", transform: "translateY(-50%)", zIndex: 10 }}
          className="btn btn-lg btn-icon btn-glass opacity-0 group-hover:opacity-100"
        >
          <ChevronLeft size={22} strokeWidth={2.2} className="dir-icon" />
        </button>
      )}
      {onNext && items.length > 1 && (
        <button
          type="button"
          data-no-drag
          aria-label={t("Next")}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onNext();
          }}
          style={{ position: "absolute", insetInlineEnd: 12, top: "38%", transform: "translateY(-50%)", zIndex: 10 }}
          className="btn btn-lg btn-icon btn-glass opacity-0 group-hover:opacity-100"
        >
          <ChevronRight size={22} strokeWidth={2.2} className="dir-icon" />
        </button>
      )}
      <ThumbsDock meta={current} />
    </div>
  );
}

function TitlePlate({ title, logo }: { title: string; logo?: string }) {
  const [logoLoaded, setLogoLoaded] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  useEffect(() => {
    setLogoLoaded(false);
    setLogoFailed(false);
  }, [logo]);
  const showLogo = !!logo && !logoFailed;
  return (
    <div className="relative mt-1 flex min-h-[64px] flex-col justify-end">
      {showLogo ? (
        <img
          src={logo}
          alt={title}
          decoding="async"
          onLoad={() => setLogoLoaded(true)}
          onError={() => setLogoFailed(true)}
          className="max-h-[88px] w-auto max-w-[58%] object-contain object-left rtl:object-right drop-shadow-[0_4px_20px_rgba(0,0,0,0.55)]"
          style={{
            opacity: logoLoaded ? 1 : 0,
            transition: "opacity 420ms cubic-bezier(0.32, 0.72, 0.24, 1)",
          }}
        />
      ) : (
        <h3 data-no-translate className="title-room line-clamp-2 font-display text-[clamp(34px,3.4vw,72px)] font-bold leading-[1.4] text-ink">
          <Kashida>{title}</Kashida>
        </h3>
      )}
    </div>
  );
}

