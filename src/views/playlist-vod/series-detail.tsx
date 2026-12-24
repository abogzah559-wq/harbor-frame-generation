import { ArrowLeft, Play } from "lucide-react";
import { useState } from "react";
import { FitText } from "@/components/fit-text";
import { Poster } from "@/components/poster";
import { useT } from "@/lib/i18n";
import type { VodEpisode, VodSeries } from "@/lib/iptv/vod";

type Props = {
  series: VodSeries;
  onBack: () => void;
  onPlay: (ep: VodEpisode) => void;
};

export function SeriesDetail({ series, onBack, onPlay }: Props) {
  const t = useT();
  const [season, setSeason] = useState<number>(series.seasons[0] ?? 1);
  const episodes = series.episodes.filter((e) => e.season === season);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start gap-4">
        <button
          onClick={onBack}
          aria-label={t("Back to library")}
          className="btn btn-icon"
        >
          <ArrowLeft size={20} strokeWidth={2} className="dir-icon" />
        </button>
        <div className="w-20 shrink-0">
          <Poster src={series.logo ?? undefined} seed={series.title} className="w-full" />
        </div>
        <div className="min-w-0 pt-1">
          <FitText as="h2" lines={2} data-no-translate className="text-title font-bold leading-[1.6] text-ink">{series.title}</FitText>
          <p className="mt-1 text-label text-ink-muted">
            {series.episodes.length === 1
              ? t("{n} episode", { n: 1 })
              : t("{n} episodes", { n: series.episodes.length })}
            {series.seasons.length > 1 ? ` · ${t("{n} seasons", { n: series.seasons.length })}` : ""}
            {series.group ? ` · ${series.group}` : ""}
          </p>
        </div>
      </div>

      {series.seasons.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {series.seasons.map((s) => (
            <button
              key={s}
              onClick={() => setSeason(s)}
              className={`chip ${season === s ? "chip-on" : ""}`}
            >
              {t("Season {n}", { n: s })}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-1">
        {episodes.map((ep) => (
          <button
            key={`${ep.season}-${ep.episode}`}
            onClick={() => onPlay(ep)}
            className="group flex items-center gap-4 rounded-xl px-3 py-3 text-start transition-colors hover:bg-elevated"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-elevated text-label font-semibold tabular-nums text-ink-muted group-hover:bg-raised group-hover:text-ink">
              {ep.episode}
            </span>
            <FitText lines={2} data-no-translate className="flex-1 text-field text-ink">{ep.title}</FitText>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-subtle opacity-0 transition-opacity group-hover:opacity-100">
              <Play size={15} fill="currentColor" />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
