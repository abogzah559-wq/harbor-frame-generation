import { ArrowLeft, ChevronDown, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Kashida } from "@/components/kashida";
import { Poster } from "@/components/poster";
import { useArabicMeta } from "@/lib/arabic-meta";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import type { PlayEpisode } from "@/lib/view";

/** What is about to be played, beside its sources: above them where the window is narrow. */
export function PickerHeader({
  meta,
  episode,
  onBack,
  onRefresh,
  refreshing = false,
}: {
  meta: Meta;
  episode?: PlayEpisode;
  /** Only where the window has no top bar to carry the way back. */
  onBack?: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  const t = useT();
  const name = useArabicMeta(meta).name;
  const facts = [meta.releaseInfo, ...(meta.genres ?? []).slice(0, 2).map((g) => t(g))].filter(Boolean).join(" · ");
  return (
    <header className="flex flex-col items-start gap-5 lg:sticky lg:top-28 lg:self-start">
      {onBack && (
        <button type="button" onClick={onBack} className="btn btn-glass">
          <ArrowLeft size={16} className="dir-icon" />
          {t("Back")}
        </button>
      )}
      {(meta.poster || meta.background) && (
        // what stands under the picture stays in the window: the header does not scroll
        <div className="hidden w-[min(100%,31vh,calc((100vh-30rem)*2/3))] lg:block">
          <Poster
            src={meta.poster ?? meta.background}
            seed={meta.id}
            lowResImdb={meta.id}
            ratio="portrait"
            className="shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)]"
          />
        </div>
      )}
      <div className="flex flex-col gap-2">
        {episode && (
          <p className="text-label font-medium text-ink-muted">
            <span data-no-translate>{name}</span>
            {" · "}
            {t("Season {s} · Episode {e}", { s: episode.imdbSeason ?? episode.season, e: episode.imdbEpisode ?? episode.episode })}
          </p>
        )}
        <h1 data-no-translate className="title-room line-clamp-3 font-display text-[clamp(32px,2.6vw,52px)] font-bold leading-[1.4] text-ink">
          <Kashida>{episode ? episode.name || t("Episode {n}", { n: episode.episode }) : name}</Kashida>
        </h1>
        {!episode && facts && <p className="text-label font-medium text-ink-muted">{facts}</p>}
        {episode?.overview && <CollapsibleOverview text={episode.overview} />}
      </div>
      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          title={t("Refresh sources")}
          className="btn btn-glass disabled:cursor-not-allowed"
        >
          <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
          {t("Refresh")}
        </button>
      )}
    </header>
  );
}

function CollapsibleOverview({ text }: { text: string }) {
  const t = useT();
  const [expanded, setExpanded] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || expanded) return;
    const check = () => setTruncated(el.scrollHeight - el.clientHeight > 2);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, [text, expanded]);
  return (
    <div className="mt-1 max-w-2xl">
      <p
        ref={ref}
        className={`text-field leading-[1.75] text-ink-muted ${expanded ? "" : "line-clamp-3"}`}
      >
        {text}
      </p>
      {(truncated || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-1.5 inline-flex items-center gap-1 text-label font-semibold text-ink-subtle transition-colors hover:text-ink"
        >
          {expanded ? t("Show less") : t("View more")}
          <ChevronDown
            size={14}
            strokeWidth={2.4}
            className={`transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}
          />
        </button>
      )}
    </div>
  );
}
