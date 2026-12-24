import { t } from "@/lib/i18n";
import { Star } from "lucide-react";
import type { SearchResults } from "@/lib/search";
import { ResultPoster } from "./result-poster";
import { useLocalizedOverview } from "@/lib/use-localized-overview";
import { useArabicMeta } from "@/lib/arabic-meta";
import { useView } from "@/lib/view";

export function TopMatch({
  match,
  onClose,
}: {
  match: NonNullable<SearchResults["topMatch"]>;
  onClose: () => void;
}) {
  const { openMeta } = useView();
  const yearTxt = match.meta.releaseInfo ?? "";
  const rating = match.voteAverage && match.voteAverage > 0 ? match.voteAverage.toFixed(1) : null;
  const synopsis = (useLocalizedOverview(match.meta) ?? "").trim();
  const arTitle = useArabicMeta(match.meta).name;

  const handleOpen = () => {
    openMeta(match.meta);
    onClose();
  };

  return (
    <section className="relative overflow-hidden rounded-xl border border-edge-soft bg-elevated/50">
      {match.backdrop && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10"
          style={{
            backgroundImage: `url(${match.backdrop})`,
            backgroundSize: "cover",
            backgroundPosition: "center 30%",
            opacity: 0.32,
            filter: "blur(28px) saturate(1.3)",
          }}
        />
      )}
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-canvas/95 via-canvas/85 to-canvas/55 rtl:bg-gradient-to-l" />

      <button
        type="button"
        onClick={handleOpen}
        className="group flex w-full items-stretch gap-7 p-7 text-start transition-transform duration-200 hover:scale-[1.005] active:scale-[0.995]"
      >
        <div className="relative aspect-[2/3] w-[180px] shrink-0 self-start [@media(max-height:800px)]:w-[128px] overflow-hidden rounded-[12px] shadow-[0_20px_60px_-20px_rgba(0,0,0,0.7)] ring-1 ring-edge-soft">
          <ResultPoster
            id={match.meta.id}
            poster={match.meta.poster}
            className="block h-full w-full"
          />
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-body font-semibold text-accent">
            {t("Top match")}
          </span>
          <h2 data-no-translate className="mt-1 font-display text-page font-bold leading-[1.35] text-ink">
            {arTitle}
          </h2>
          <div className="mt-3 flex flex-wrap items-center gap-2.5 text-label text-ink-muted">
            <span className="font-medium">{match.kind === "movie" ? t("Movie") : t("TV series")}</span>
            {yearTxt && (
              <>
                <Dot />
                <span>{yearTxt}</span>
              </>
            )}
            {rating && (
              <>
                <Dot />
                <span className="flex items-center gap-1.5 text-ink">
                  <Star size={14} className="text-amber-400" fill="currentColor" strokeWidth={0} />
                  {rating}
                </span>
              </>
            )}
          </div>
          {synopsis && (
            <p className="mt-4 line-clamp-3 max-w-[60ch] text-field leading-relaxed text-ink-muted">
              {synopsis}
            </p>
          )}
          <div className="btn btn-primary mt-6 self-start">
            {t("Open")}
          </div>
        </div>
      </button>
    </section>
  );
}

function Dot() {
  return <span aria-hidden className="h-1 w-1 rounded-full bg-ink-subtle" />;
}
