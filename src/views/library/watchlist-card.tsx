import { Bookmark, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useArabicMeta } from "@/lib/arabic-meta";
import { FitText } from "@/components/fit-text";
import { Poster, usePosterChain } from "@/components/poster";
import { narrowMediaType, type Meta } from "@/lib/cinemeta";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { useInWatchlist } from "@/lib/watchlist";
import { useContextMenu } from "@/lib/context-menu";
import { useT } from "@/lib/i18n";
import { hydrateLibraryMeta } from "./hydrate-meta";
import { useUnsave } from "./use-unsave";
import { ahead } from "@/lib/visibility";

/** `ids`: the other ids the title has in the lists the card stands for. */
export function WatchlistCard({
  meta,
  ids,
  onRemove,
}: {
  meta: Meta;
  ids?: string[];
  onRemove?: () => void;
}) {
  const t = useT();
  const { openMeta } = useView();
  const { open: openContextMenu } = useContextMenu();
  const { settings } = useSettings();
  const unsave = useUnsave();
  const inList = useInWatchlist(meta.id, ids);
  const cardRef = useRef<HTMLDivElement>(null);
  const posterRef = useRef<HTMLDivElement>(null);
  const [hydrated, setHydrated] = useState<Meta | null>(null);
  const [posterFailed, setPosterFailed] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const posterFailedOnceRef = useRef(false);
  useEffect(() => {
    posterFailedOnceRef.current = false;
    setPosterFailed(false);
  }, [meta.id]);
  const onPosterError = useCallback(() => {
    if (posterFailedOnceRef.current) return;
    posterFailedOnceRef.current = true;
    setPosterFailed(true);
  }, []);
  useEffect(() => {
    if (meta.poster && meta.name && !posterFailed) {
      setHydrated(null);
      return;
    }
    const el = cardRef.current;
    if (!el) return;
    let cancelled = false;
    const run = () => {
      hydrateLibraryMeta(meta.id, narrowMediaType(meta.type), settings.tmdbKey ?? null)
        .then((full) => {
          if (cancelled || !full) return;
          setHydrated(full);
        })
        .catch(() => {});
    };
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          run();
          io.disconnect();
        }
      },
      ahead(300),
    );
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
    };
  }, [meta.id, meta.type, meta.poster, meta.name, settings.tmdbKey, posterFailed]);
  const display: Meta = useArabicMeta(hydrated ? { ...meta, ...hydrated, id: meta.id, type: meta.type } : meta);
  const open = () => openMeta(display);
  const poster = usePosterChain(
    settings.rpdbKey,
    display.id,
    display.poster,
    display.type === "series" ? "series" : "movie",
  );
  return (
    <div
      ref={cardRef}
      className="group relative flex flex-col gap-2 text-start"
      onMouseLeave={() => setConfirm(false)}
      onContextMenu={(e) => openContextMenu(e, { kind: "meta", meta: display })}
    >
      <div className="relative transition-transform duration-200 group-hover:scale-[1.02]">
        <div
          ref={posterRef}
          role="button"
          tabIndex={0}
          onClick={open}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              open();
            }
          }}
          className="relative aspect-[2/3] cursor-pointer overflow-hidden rounded-xl bg-elevated shadow-[0_2px_8px_-2px_rgba(0,0,0,0.4)] outline-none ring-offset-2 ring-offset-canvas focus-visible:ring-2 focus-visible:ring-ink"
        >
          <Poster
            src={poster.src}
            seed={display.id}
            className="h-full w-full"
            onError={() => {
              poster.onError();
              onPosterError();
            }}
          />
        </div>
        {inList && (
          <button
            type="button"
            onClick={() => {
              // The button goes with the mark; the focus stays on the card.
              posterRef.current?.focus({ preventScroll: true });
              unsave({ ...meta, altIds: ids });
            }}
            title={t("Remove from watchlist")}
            aria-label={t("Remove from watchlist")}
            className="group/mark absolute start-0 top-0 flex h-10 w-10 items-center justify-center rounded-full outline-none"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink/80 text-canvas ring-offset-2 ring-offset-canvas transition-transform duration-150 group-hover/mark:scale-[1.2] group-hover/mark:bg-ink group-focus-visible/mark:bg-ink group-focus-visible/mark:ring-2 group-focus-visible/mark:ring-ink">
              <Bookmark size={12} strokeWidth={2.6} fill="currentColor" />
            </span>
          </button>
        )}
        {onRemove && (
          <button
            type="button"
            onClick={() => {
              if (confirm) {
                onRemove();
                setConfirm(false);
              } else {
                setConfirm(true);
              }
            }}
            className={`absolute end-2 top-2 flex h-7 items-center justify-center gap-1 rounded-full text-white shadow-[0_2px_8px_rgba(0,0,0,0.4)] transition-all duration-200 ${
              confirm
                ? "bg-danger px-2.5 text-caption font-semibold"
                : "w-7 bg-canvas/70 opacity-0 hover:bg-canvas/90 focus-visible:opacity-100 group-hover:opacity-100"
            }`}
            aria-label={confirm ? t("Confirm remove from library") : t("Remove from library")}
          >
            <Trash2 size={12} strokeWidth={2.2} />
            {confirm && t("Remove")}
          </button>
        )}
      </div>
      <button type="button" onClick={open} className="text-start">
        <FitText lines={2} data-no-translate className="text-label font-medium text-ink transition-colors hover:text-accent">
          {display.name || meta.id}
        </FitText>
        {display.releaseInfo && (
          <p className="text-caption text-ink-subtle">{display.releaseInfo}</p>
        )}
      </button>
    </div>
  );
}
