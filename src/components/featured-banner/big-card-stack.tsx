import { ChevronLeft, ChevronRight, Info } from "lucide-react";
import { HeroPicture } from "@/components/hero-picture";
import { TitlePlate } from "@/components/title-plate";
import type { Meta } from "@/lib/cinemeta";
import { isRtl, useT, useUiLanguage } from "@/lib/i18n";
import { useOnboarding } from "@/lib/onboarding";
import { useTmdbImdbId } from "@/lib/providers/tmdb";
import { useSettings } from "@/lib/settings";
import { SLIDE_EASE, SLIDE_MS, type Banner } from "@/lib/use-banner";
import { useView } from "@/lib/view";
import { MetaAwardsCorner } from "../meta-awards-corner";
import { THUMBS_HINT, ThumbsDock } from "./thumbs-dock";

const FADE = { transition: `opacity ${SLIDE_MS}ms ${SLIDE_EASE}` };

export function BigCardStack({ items, banner }: { items: Meta[]; banner: Banner }) {
  const { settings } = useSettings();
  const { openMeta } = useView();
  const t = useT();
  const rtl = isRtl(useUiLanguage());
  const current = items[banner.active] ?? items[0];
  const resolvedImdb = useTmdbImdbId(current.id);
  const several = items.length > 1;
  // The words keep clear of the thumbs, and of what is said about them once.
  const end = useOnboarding().isDismissed(THUMBS_HINT) ? "end-44" : "end-[372px]";

  return (
    <div
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        const side = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
        if (side) banner.step((side * (rtl ? -1 : 1)) as 1 | -1);
        else if (e.key === "Enter" || e.key === " ") openMeta(current);
        else return;
        e.preventDefault();
      }}
      onClick={() => openMeta(current)}
      {...banner.dragHandlers}
      className={`group relative isolate block h-full min-h-[clamp(420px,54vh,660px)] w-full min-w-0 touch-pan-y overflow-hidden rounded-xl bg-canvas text-start ${
        banner.dragging ? "cursor-grabbing select-none" : "cursor-pointer"
      }`}
    >
      {items.map((m, i) => {
        const place = banner.placeOf(i);
        if (place === undefined) return null;
        const url = m.background ?? m.poster;
        return (
          <div key={m.id} aria-hidden={place !== 0} className="absolute inset-0" style={{ ...FADE, opacity: place === 0 ? 1 : 0 }}>
            {url && (
              <HeroPicture
                owner={m.id}
                url={url}
                fallback={m.poster}
                fullQuality={settings.heroFullQuality}
                onReady={() => banner.onReady(m.id)}
              />
            )}
          </div>
        );
      })}
      {/* The picture's own edge: a hairline, so a dark picture still ends somewhere. */}
      <div aria-hidden className="absolute inset-0 rounded-xl bg-gradient-to-t from-canvas via-canvas/35 via-35% to-transparent to-70% shadow-[inset_0_0_0_1px_var(--color-edge-soft)]" />
      {items.map((m, i) => {
        const place = banner.placeOf(i);
        if (place === undefined) return null;
        return (
          <div
            key={m.id}
            aria-hidden={place !== 0}
            className={`absolute start-8 ${end} bottom-7 flex flex-col`}
            style={{ ...FADE, opacity: place === 0 ? 1 : 0 }}
          >
            <span className="text-field font-medium text-ink">{t("Featured")}</span>
            <TitlePlate meta={m} size="card" as="h3" active={place === 0} className="mt-1" />
            <div className="mt-2 flex items-center gap-3 text-field font-medium text-ink">
              {m.releaseInfo && <span>{m.releaseInfo}</span>}
              {m.genres && m.genres.length > 0 && (
                <span className="text-ink-muted">{m.genres.slice(0, 2).map((g) => t(g)).join(" · ")}</span>
              )}
            </div>
            {/* The whole picture is the button; this shows it. */}
            <span className="btn btn-primary mt-5 self-start">
              <Info size={16} strokeWidth={2} />
              {t("More info")}
            </span>
          </div>
        );
      })}
      <div className="pointer-events-none absolute end-8 top-7 z-10">
        <MetaAwardsCorner meta={current} imdbId={resolvedImdb} />
      </div>
      {several && (
        <>
          <StepButton label={t("Previous")} className="start-3" onStep={() => banner.step(-1)}>
            <ChevronLeft size={22} strokeWidth={2.2} className="dir-icon" />
          </StepButton>
          <StepButton label={t("Next")} className="end-3" onStep={() => banner.step(1)}>
            <ChevronRight size={22} strokeWidth={2.2} className="dir-icon" />
          </StepButton>
        </>
      )}
      <ThumbsDock meta={current} />
    </div>
  );
}

function StepButton({
  label,
  className,
  onStep,
  children,
}: {
  label: string;
  className: string;
  onStep: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onStep();
      }}
      className={`btn btn-lg btn-icon btn-glass absolute top-[38%] z-10 -translate-y-1/2 opacity-0 focus-visible:opacity-100 group-hover:opacity-100 ${className}`}
    >
      {children}
    </button>
  );
}
