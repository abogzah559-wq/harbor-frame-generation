import { Bookmark } from "lucide-react";
import { useArabicMeta } from "@/lib/arabic-meta";
import { memo, useMemo } from "react";
import { awardSourceMeta, findTopAward, parseAwardYear } from "@/lib/anime-awards";
import type { Meta } from "@/lib/cinemeta";
import { useContextMenu } from "@/lib/context-menu";
import {
  hoverPreviewBlur,
  hoverPreviewEnter,
  hoverPreviewFocus,
  hoverPreviewLeave,
} from "@/lib/hover-preview/store";
import { useT } from "@/lib/i18n";
import { useTmdbImdbId } from "@/lib/providers/tmdb";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { useInWatchlist } from "@/lib/watchlist";
import { Poster, usePosterChain } from "./poster";
import { animeAwardTitle, awardCategory } from "@/lib/i18n/awards";

function AwardDot({ name, year }: { name: string; year?: number }) {
  const win = findTopAward(name, year);
  if (!win) return null;
  const src = awardSourceMeta(win.source);
  return (
    <span
      className="pointer-events-none absolute start-1.5 top-1.5 flex h-6 items-center gap-1 rounded-md bg-canvas/90 px-1.5 text-micro font-bold text-ink ring-1 ring-edge-soft/60"
      title={`${animeAwardTitle(win.source)} · ${awardCategory(win.categoryName)} (${win.year})`}
    >
      <img
        src={src.iconSmall}
        alt=""
        width={10}
        height={10}
        className={`h-2.5 w-2.5 shrink-0 object-contain ${win.source === "animation_kobe" ? "brightness-0 invert" : ""}`}
        draggable={false}
      />
      <span className="whitespace-nowrap">{win.year}</span>
    </span>
  );
}

function WatchlistDot() {
  const t = useT();
  return (
    <span
      className="pointer-events-none absolute end-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-canvas/85 text-ink ring-1 ring-edge-soft/70"
      title={t("In your watchlist")}
      aria-label={t("In watchlist")}
    >
      <Bookmark size={11} strokeWidth={2.6} fill="currentColor" />
    </span>
  );
}

type RankCardProps = { meta: Meta; rank: number; anime?: boolean };

/** The place as an outline, which fills with colour under the mouse. */
function RankNumber({ rank, anime, filled }: { rank: number; anime?: boolean; filled?: boolean }) {
  // The poster would cover the first digit of 10, so two digits are as wide as one.
  const two = rank > 9;
  return (
    <span
      aria-hidden
      className={`harbor-rank-num pointer-events-none absolute top-0 ${two ? "origin-bottom-left rtl:origin-bottom-right" : "origin-bottom"} font-bold leading-[0.85] ${anime ? "font-anime" : ""} ${
        filled
          ? "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
          : "text-transparent group-hover:opacity-0 group-focus-visible:opacity-0"
      }`}
      style={{
        fontFamily: anime ? undefined : '"Fraunces", "Iowan Old Style", "Georgia", serif',
        fontSize: "calc(100cqw * 240 / 228)",
        letterSpacing: two ? "-0.12em" : anime ? "-0.02em" : "-0.05em",
        scale: two ? "0.46 1" : undefined,
        // The tight spacing also pulls the box in, and the digit would stand out over the page's margin.
        insetInlineStart: anime && !two ? "0.03em" : "0.06em",
        WebkitTextStroke: filled ? undefined : `${two ? 3.5 : 2.5}px color-mix(in srgb, var(--color-ink) 78%, transparent)`,
      }}
    >
      {filled ? <span className="harbor-rank-fill inline-block">{rank}</span> : rank}
    </span>
  );
}

export const TopRankCard = memo(function TopRankCard({ meta: rawMeta, rank, anime }: RankCardProps) {
  const meta = useArabicMeta(rawMeta);
  const { openMeta } = useView();
  const { open: openContextMenu } = useContextMenu();
  const { settings } = useSettings();
  const resolvedImdb = useTmdbImdbId(meta.id);
  const altIds = useMemo(() => [resolvedImdb], [resolvedImdb]);
  const inWatchlist = useInWatchlist(meta.id, altIds);
  const poster = usePosterChain(
    settings.rpdbKey,
    meta.id,
    meta.poster,
    meta.type === "series" ? "series" : "movie",
  );
  return (
    <button
      onClick={() => openMeta(meta)}
      onContextMenu={(e) => openContextMenu(e, { kind: "meta", meta })}
      onFocus={(e) => hoverPreviewFocus(meta, e.currentTarget)}
      onBlur={(e) => hoverPreviewBlur(e.currentTarget)}
      className="group relative flex w-full min-w-0 flex-col items-end hover:z-20 focus-visible:z-20"
      style={{ containerType: "inline-size" }}
    >
      <RankNumber rank={rank} anime={anime} />
      <RankNumber rank={rank} anime={anime} filled />
      <div
        data-preview-anchor
        onPointerEnter={(e) => hoverPreviewEnter(meta, e.currentTarget, e.buttons)}
        onPointerLeave={(e) => hoverPreviewLeave(e.currentTarget)}
        className="harbor-rank-poster relative z-10 w-[60%]"
      >
        <Poster src={poster.src} onError={poster.onError} seed={meta.id} ratio="portrait" className="harbor-card-ring" />
        {inWatchlist && <WatchlistDot />}
        <AwardDot name={meta.name} year={parseAwardYear(meta.releaseInfo)} />
      </div>
      <p data-no-translate className="mt-2.5 w-[60%] truncate text-start text-field font-medium text-ink">
        {meta.name}
      </p>
    </button>
  );
});
