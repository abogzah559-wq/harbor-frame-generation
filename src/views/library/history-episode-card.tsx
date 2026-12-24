import { useArabicMeta } from "@/lib/arabic-meta";
import { FitText } from "@/components/fit-text";
import { Picture } from "@/components/picture";
import { useArabicEpisode } from "@/lib/arabic-text";
import { Play, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type Meta } from "@/lib/cinemeta";
import { useContextMenu } from "@/lib/context-menu";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { fetchSeasonEpisodes } from "@/lib/series-episodes";
import { type HistoryEntry } from "./history-tab";
import { episodeLabel } from "@/lib/i18n/format";
import { ahead } from "@/lib/visibility";

export function HistoryEpisodeCard({
  entry,
  onRemove,
}: {
  entry: HistoryEntry;
  onRemove?: (stremioId: string) => void;
}) {
  const t = useT();
  const { openMeta } = useView();
  const { settings } = useSettings();
  const { open: openContextMenu } = useContextMenu();
  const cardRef = useRef<HTMLButtonElement>(null);
  const [still, setStill] = useState<string | undefined>();
  const [epTitle, setEpTitle] = useState<string | null>(null);
  const name = useArabicMeta(entry.meta).name || entry.meta.id;
  const { name: epName, waiting } = useArabicEpisode({ name: epTitle ?? "" });

  const isEpisode = entry.meta.type === "series" && !!entry.season && !!entry.episode;

  useEffect(() => {
    setStill(undefined);
    setEpTitle(null);
    if (!isEpisode) return;
    const el = cardRef.current;
    if (!el) return;
    let cancelled = false;
    let started = false;
    const run = () => {
      if (started) return;
      started = true;
      const metaLike: Meta = { id: entry.meta.id, type: "series", name: entry.meta.name };
      fetchSeasonEpisodes(metaLike, entry.season!, { tmdbKey: settings.tmdbKey })
        .then((eps) => {
          if (cancelled) return;
          const found = eps.find((e) => e.episode === entry.episode);
          if (found?.still) setStill(found.still);
          if (found?.name) setEpTitle(found.name);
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
      ahead(200),
    );
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
    };
  }, [entry.meta.id, entry.meta.name, entry.season, entry.episode, isEpisode, settings.tmdbKey]);

  const pictures = [still, entry.meta.background, entry.meta.poster].map((u) => u && downscale(u));
  const remaining =
    entry.durationMs > 0 && !entry.watched
      ? formatRemaining(t, entry.durationMs - entry.timeOffsetMs)
      : "";

  const open = () =>
    openMeta(
      entry.meta,
      isEpisode ? { episodeHint: { season: entry.season!, episode: entry.episode! } } : undefined,
    );

  return (
    <div className="group relative w-full min-w-0">
      <button
        ref={cardRef}
        onClick={open}
        onContextMenu={(e) => openContextMenu(e, { kind: "meta", meta: entry.meta })}
        className="flex w-full min-w-0 flex-col gap-2.5 text-start"
      >
        <div className="relative aspect-[16/9] overflow-hidden rounded-xl bg-elevated shadow-[0_2px_8px_-2px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.06)] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,0.61,0.36,1)] group-hover:scale-[1.02]">
          <div className="absolute inset-0 bg-gradient-to-br from-raised via-elevated to-surface" />
          <Picture owner={`${entry.meta.id}:${entry.season}:${entry.episode}`} sources={pictures} className="brightness-95" />
          <div className="absolute inset-0 shadow-[inset_0_0_90px_rgba(0,0,0,0.4)]" />
          <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-canvas/80 to-transparent" />
          {entry.watched ? (
            <div className="absolute bottom-2 start-2 flex items-center gap-1.5 rounded-md bg-canvas/95 px-2 py-1 text-caption">
              <RotateCcw size={11} strokeWidth={2.4} className="shrink-0 text-emerald-300" />
              <span className="shrink-0 font-medium text-emerald-200">{t("Watched")}</span>
            </div>
          ) : remaining ? (
            <div className="absolute bottom-2 start-2 flex items-center gap-1.5 rounded-md bg-canvas/95 px-2 py-1 text-caption">
              <Play size={11} fill="currentColor" className="shrink-0 text-ink" />
              <span className="shrink-0 text-ink-muted">{remaining}</span>
            </div>
          ) : null}
          {entry.progress > 0 && (
            <div className="absolute inset-x-0 bottom-0 h-1 bg-canvas/40">
              <div className="h-full bg-accent" style={{ width: `${entry.progress * 100}%` }} />
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          {isEpisode ? (
            <>
              <FitText data-no-translate className="text-caption font-semibold uppercase text-ink-subtle">{name}</FitText>
              <FitText dir="rtl" lines={2} data-no-translate className="text-label font-medium text-ink">
                {[episodeLabel(entry.season!, entry.episode!), !waiting && epName].filter(Boolean).join(" · ")}
              </FitText>
            </>
          ) : (
            <FitText lines={2} data-no-translate className="text-label font-medium text-ink">{name}</FitText>
          )}
          {entry.watchedAt && (
            <p className="text-caption text-ink-subtle">{formatShortDate(entry.watchedAt)}</p>
          )}
        </div>
      </button>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex aspect-[16/9] items-center justify-center opacity-0 transition-opacity duration-[220ms] group-hover:opacity-100 group-focus-within:opacity-100">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            open();
          }}
          aria-label={t("Play")}
          title={t("Play")}
          className="btn btn-lg btn-icon pointer-events-auto"
        >
          <Play size={20} fill="currentColor" className="ml-0.5 text-ink" />
        </button>
      </div>
      {onRemove && entry.stremioId && (
        <RemoveButton onRemove={() => onRemove(entry.stremioId as string)} />
      )}
    </div>
  );
}

function RemoveButton({ onRemove }: { onRemove: () => void }) {
  const t = useT();
  const [confirm, setConfirm] = useState(false);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        if (confirm) {
          onRemove();
          setConfirm(false);
        } else {
          setConfirm(true);
        }
      }}
      onMouseLeave={() => setConfirm(false)}
      aria-label={confirm ? t("Confirm remove from history") : t("Remove from history")}
      className={`absolute end-2 top-2 z-10 flex h-7 items-center justify-center gap-1 rounded-full text-white shadow-[0_2px_8px_rgba(0,0,0,0.4)] transition-all duration-200 ${
        confirm
          ? "bg-danger px-2.5 text-caption font-semibold"
          : "w-7 bg-canvas/70 opacity-0 hover:bg-canvas/90 group-hover:opacity-100"
      }`}
    >
      <Trash2 size={12} strokeWidth={2.2} />
      {confirm && t("Remove")}
    </button>
  );
}

function downscale(url: string): string {
  return url.replace(/\/t\/p\/(original|w1280|w780|w500)\//, "/t/p/w500/");
}

function formatShortDate(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${mm}/${dd}/${d.getFullYear()}`;
}

function formatRemaining(
  t: (key: string, vars?: Record<string, string | number>) => string,
  ms: number,
): string {
  const minutes = Math.max(0, Math.round(ms / 60000));
  if (minutes < 60) return t("{m}m left", { m: minutes });
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? t("{h}h left", { h }) : t("{h}h {m}m left", { h, m });
}
