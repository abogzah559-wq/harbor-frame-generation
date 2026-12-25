import { Bookmark, BookmarkCheck, ChevronLeft, ChevronRight, Play } from "lucide-react";
import { useMemo, useState } from "react";
import { awardSourceMeta, findTopAward, parseAwardYear } from "@/lib/anime-awards";
import { RowSkeleton } from "@/components/row-skeleton";
import type { Meta } from "@/lib/cinemeta";
import { isSaved, toggleSaved } from "@/lib/feed";
import { useT, t, t as uiText } from "@/lib/i18n";
import { useMalRating } from "@/lib/mal-rating";
import { useSettings } from "@/lib/settings";
import { SLIDE_EASE, SLIDE_MS, useWatched } from "@/lib/use-banner";
import { useView } from "@/lib/view";
import { BannerSkeleton } from "./banner-skeleton";
import { BannerStory } from "./banner-story";
import { HeroPager } from "./hero-pager";
import { HeroPicture } from "./hero-picture";
import { MalLogo } from "./icons/mal-logo";
import { PickCard } from "./pick-card";
import { Row } from "./row";
import { TitlePlate } from "./title-plate";
import { useReady } from "@/lib/title-ahead";
import { useSteadyBanner } from "./use-steady-banner";
import { animeAwardTitle, awardCategory, awardWinner } from "@/lib/i18n/awards";

const ROTATE_MS = 14000;
const FADE = { transition: `opacity ${SLIDE_MS}ms ${SLIDE_EASE}` };

/** Without slides it keeps their room, until they are there. */
export function AnimeHero({
  slides: given,
  topPicks,
}: {
  slides: Meta[];
  topPicks: Meta[];
}) {
  const { settings } = useSettings();
  const t = useT();
  const { slides, active, banner } = useSteadyBanner(useMemo(() => given.map((meta) => ({ meta })), [given]));
  const { around, free } = useWatched();
  const drawn = slides.flatMap(({ meta }, i) => {
    const place = banner.placeOf(i);
    return place === undefined ? [] : [{ meta, active: place === 0 }];
  });

  return (
    <section
      {...around}
      className="relative -mx-gutter -mt-28"
    >
      <div className="absolute inset-0 z-0 overflow-hidden">
        {drawn.map((s) => (
          <div key={s.meta.id} aria-hidden={!s.active} className="absolute inset-0" style={{ ...FADE, opacity: s.active ? 1 : 0 }}>
            <HeroPicture
              meta={s.meta}
              fullQuality={settings.heroFullQuality}
              className="absolute inset-0"
              onReady={() => banner.onReady(s.meta.id)}
            />
          </div>
        ))}
        <div aria-hidden className="harbor-scrim-side absolute inset-0" />
        {/* a hair past the picture's edge, which would show as a line */}
        <div aria-hidden className="harbor-scrim-bottom absolute inset-x-0 -bottom-px h-[85%]" />
      </div>

      <div className="relative z-10 flex h-[clamp(500px,calc(100vh-430px),900px)] items-end px-gutter pb-8">
        {drawn.length === 0 && <BannerSkeleton />}
        {drawn.map((s) => (
          <div
            key={s.meta.id}
            inert={!s.active}
            className={`flex max-w-[var(--banner-text)] flex-col items-start ${s.active ? "relative" : "absolute bottom-8 start-gutter"}`}
            style={{ ...FADE, opacity: s.active ? 1 : 0 }}
          >
            <SlideText meta={s.meta} active={s.active} />
          </div>
        ))}
        {slides.length > 1 && (
          <div className="ms-auto flex items-center gap-2 pb-1.5">
            <button type="button" onClick={() => banner.step(-1)} aria-label={t("Previous")} className="btn btn-icon btn-glass">
              <ChevronLeft size={22} className="dir-icon" />
            </button>
            <button type="button" onClick={() => banner.step(1)} aria-label={t("Next")} className="btn btn-icon btn-glass">
              <ChevronRight size={22} className="dir-icon" />
            </button>
          </div>
        )}
      </div>

      <div className="relative z-10 flex flex-col gap-4 px-gutter">
        <div className="flex min-h-10 items-center justify-between gap-4">
          <h2 className="section-title">{t("Top Picks for You")}</h2>
          <HeroPager
            count={slides.length}
            active={banner.pointed}
            onJump={banner.jump}
            fill={{ ms: ROTATE_MS, running: free && banner.pointed === active, onDone: banner.advance }}
            className="-me-2.5"
          />
        </div>
        {topPicks.length > 0 ? (
          <Row scrollKey="anime:topPicks">
            {topPicks.map((m) => (
              <PickCard key={m.id} meta={m} />
            ))}
          </Row>
        ) : (
          <RowSkeleton title={null} />
        )}
      </div>
    </section>
  );
}

function SlideText({ meta, active }: { meta: Meta; active: boolean }) {
  const { openMeta } = useView();
  const t = useT();
  useReady(meta, active);
  const rating = useMalRating(meta);
  const [saved, setSaved] = useState(() => isSaved(meta.id));
  return (
    <>
      <CrunchyrollBadge name={meta.name} year={parseAwardYear(meta.releaseInfo)} />
      <TitlePlate meta={meta} as="h1" active={active} />
      <HeroTags meta={meta} rating={rating} />
      <BannerStory meta={meta} lines={2} className="max-w-[760px]" />
      <div className="mt-7 flex items-center gap-3">
        <button type="button" onClick={() => openMeta(meta)} className="btn btn-lg btn-primary">
          <Play size={18} fill="currentColor" />
          {t("Start Watching")}
        </button>
        <button
          type="button"
          onClick={() => {
            toggleSaved(meta.id);
            setSaved(isSaved(meta.id));
          }}
          aria-label={saved ? t("Remove from saved") : t("Save for later")}
          aria-pressed={saved}
          className="btn btn-lg btn-icon btn-glass"
        >
          {saved ? <BookmarkCheck size={20} className="text-accent" /> : <Bookmark size={20} />}
        </button>
      </div>
    </>
  );
}

function CrunchyrollBadge({ name, year }: { name: string; year?: number }) {
  const t = useT();
  const [hover, setHover] = useState(false);
  const win = findTopAward(name, year);
  if (!win) return null;
  const src = awardSourceMeta(win.source);
  const category = win.isAOTY ? t("Anime of the Year") : awardCategory(win.categoryName);
  const label = `${category} ${win.year}`;
  const iconCls = `h-4 w-4 shrink-0 object-contain ${win.source === "animation_kobe" ? "brightness-0 invert" : ""}`;
  const tipIconCls = `h-3.5 w-3.5 object-contain ${win.source === "animation_kobe" ? "brightness-0 invert" : ""}`;
  return (
    <div
      className="relative inline-flex items-center gap-2 self-start"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <img
        src={src.iconSmall}
        alt=""
        width={16}
        height={16}
        className={iconCls}
        draggable={false}
      />
      <span className="text-body font-semibold text-ink">
        {label}
      </span>
      <div
        role="tooltip"
        className={`pointer-events-none absolute start-0 top-full z-30 mt-2 w-max max-w-[280px] origin-top-left rtl:origin-top-right rounded-xl border border-edge-soft/70 bg-elevated/95 px-3.5 py-2.5 text-start shadow-[0_18px_40px_-16px_rgba(0,0,0,0.8)] transition-all duration-150 ${
          hover ? "scale-100 opacity-100" : "scale-95 opacity-0"
        }`}
      >
        <div className="flex items-center gap-2">
          <img src={src.iconSmall} alt="" width={14} height={14} className={tipIconCls} draggable={false} />
          <span className="text-caption font-bold text-accent">
            {animeAwardTitle(win.source)}
          </span>
        </div>
        <div className="mt-1 text-label font-semibold text-ink">
          {category}
        </div>
        <div data-no-translate className="mt-0.5 text-caption text-ink-muted">
          {t("{year} ceremony", { year: win.year })} · {awardWinner(win.title)}
        </div>
      </div>
    </div>
  );
}

function HeroTags({ meta, rating }: { meta: Meta; rating: string | null | undefined }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-field font-medium text-ink">
      {meta.releaseInfo && <span>{meta.releaseInfo}</span>}
      {rating && (
        <span className="flex items-center gap-1.5">
          <MalLogo className="h-[13px] w-auto text-ink-muted" />
          {rating}
        </span>
      )}
      <span>{t("Subtitled")}</span>
      {(meta.genres?.length ?? 0) > 0 && (
        <span className="text-ink-muted">{meta.genres!.slice(0, 3).map((g) => uiText(g)).join(" · ")}</span>
      )}
    </div>
  );
}
