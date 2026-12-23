import { Bookmark, BookmarkCheck, ChevronLeft, ChevronRight, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { awardSourceMeta, findTopAward, parseAwardYear } from "@/lib/anime-awards";
import type { Meta } from "@/lib/cinemeta";
import { isSaved, toggleSaved } from "@/lib/feed";
import { useT, t, t as uiText } from "@/lib/i18n";
import { kitsuCoverImage, parseKitsuId } from "@/lib/providers/kitsu";
import { resolveHeroBackdrop } from "@/lib/anime-backdrop";
import { resolveLogo } from "@/lib/logo";
import { useMalRating } from "@/lib/mal-rating";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { observe, usePageVisible } from "@/lib/visibility";
import { HeroPager } from "./hero-pager";
import { MalLogo } from "./icons/mal-logo";
import { Kashida } from "./kashida";
import { PickCard } from "./pick-card";
import { Row } from "./row";
import { animeAwardTitle, awardCategory } from "@/lib/i18n/awards";

const ROTATE_MS = 14000;
const FADE_MS = 700;

export function AnimeHero({
  slides,
  topPicks,
}: {
  slides: Meta[];
  topPicks: Meta[];
}) {
  const { settings } = useSettings();
  const { openMeta } = useView();
  const t = useT();
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(true);
  const visible = usePageVisible();
  const [logos, setLogos] = useState<Record<string, string | undefined>>({});
  const [covers, setCovers] = useState<Record<string, string | null>>({});
  const [hdBackdrops, setHdBackdrops] = useState<Record<string, string | undefined>>({});
  const [savedTick, setSavedTick] = useState(0);

  useEffect(() => {
    setHdBackdrops({});
  }, [settings.tmdbKey]);

  useEffect(() => {
    if (slides.length === 0) return;
    const el = document.getElementById("anime-hero-section");
    if (!el) return;
    return observe(el, setInView);
  }, [slides.length]);

  useEffect(() => {
    if (active >= slides.length && slides.length > 0) setActive(0);
  }, [slides.length, active]);

  useEffect(() => {
    if (slides.length === 0) return;
    const current = slides[active];
    if (!current || current.id in logos) return;
    let cancelled = false;
    setLogos((prev) => ({ ...prev, [current.id]: undefined }));
    resolveLogo(settings.tmdbKey, current)
      .then((url) => {
        if (cancelled) return;
        setLogos((prev) => ({ ...prev, [current.id]: url }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [active, slides, settings.tmdbKey, logos]);

  useEffect(() => {
    if (slides.length === 0) return;
    const current = slides[active];
    if (!current || current.id in covers) return;
    const kitsuId = parseKitsuId(current.id);
    if (kitsuId == null) {
      setCovers((prev) => ({ ...prev, [current.id]: null }));
      return;
    }
    let cancelled = false;
    kitsuCoverImage(kitsuId)
      .then((url) => {
        if (cancelled) return;
        setCovers((prev) => ({ ...prev, [current.id]: url }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [active, slides, covers]);

  useEffect(() => {
    if (slides.length === 0) return;
    const current = slides[active];
    if (!current || current.id in hdBackdrops) return;
    let cancelled = false;
    setHdBackdrops((prev) => ({ ...prev, [current.id]: undefined }));
    resolveHeroBackdrop(settings.tmdbKey, current)
      .then((url) => {
        if (cancelled) return;
        setHdBackdrops((prev) => ({ ...prev, [current.id]: url }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [active, slides, settings.tmdbKey, hdBackdrops]);

  const malRating = useMalRating(slides[active]);
  if (slides.length === 0) return null;

  const current = slides[active];
  const logo = logos[current.id];
  const saved = isSaved(current.id);

  const next = () => setActive((i) => (i + 1) % slides.length);
  const prev = () => setActive((i) => (i - 1 + slides.length) % slides.length);

  return (
    <section
      id="anime-hero-section"
      className="relative -mx-gutter -mt-28"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="absolute inset-0 z-0 overflow-hidden">
        {slides.map((m, i) => {
          const hd = hdBackdrops[m.id];
          const cover = covers[m.id];
          const src = hd || cover || m.background || m.poster;
          if (!src) return null;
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
              <img
                src={src}
                alt=""
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover"
                style={{ objectPosition: "75% center" }}
              />
            </div>
          );
        })}
        <div aria-hidden className="harbor-scrim-side absolute inset-0" />
        <div aria-hidden className="harbor-scrim-bottom absolute inset-x-0 bottom-0 h-[85%]" />
      </div>

      <div className="relative z-10 flex h-[clamp(500px,calc(100vh-430px),900px)] items-end px-gutter pb-8">
        <div
          className="flex max-w-[min(760px,60vw)] flex-col items-start"
          style={{ transition: `opacity ${FADE_MS}ms ease-out` }}
        >
          <CrunchyrollBadge name={current.name} year={parseAwardYear(current.releaseInfo)} />
          <HeroLogo title={current.name} logo={logo} />
          <HeroTags meta={current} rating={malRating} />
          {current.description && (
            <p className="mt-4 line-clamp-2 text-subtitle leading-[1.75] text-ink-muted">
              {current.description}
            </p>
          )}
          <div className="mt-7 flex items-center gap-3">
            <button
              type="button"
              onClick={() => openMeta(current)}
              className="btn btn-lg btn-primary"
            >
              <Play size={18} fill="currentColor" />
              {t("Start Watching")}
            </button>
            <button
              type="button"
              onClick={() => {
                toggleSaved(current.id);
                setSavedTick((t) => t + 1);
              }}
              aria-label={saved ? t("Remove from saved") : t("Save for later")}
              aria-pressed={saved}
              className="btn btn-lg btn-icon btn-glass"
            >
              {saved ? <BookmarkCheck size={20} className="text-accent" /> : <Bookmark size={20} />}
            </button>
          </div>
        </div>
      </div>

      {slides.length > 1 && (
        <>
          <button
            type="button"
            onClick={prev}
            aria-label={t("Previous")}
            className="btn btn-icon btn-glass absolute start-3 top-[300px] z-20"
          >
            <ChevronLeft size={22} className="dir-icon" />
          </button>
          <button
            type="button"
            onClick={next}
            aria-label={t("Next")}
            className="btn btn-icon btn-glass absolute end-3 top-[300px] z-20"
          >
            <ChevronRight size={22} className="dir-icon" />
          </button>
        </>
      )}

      <div className="relative z-10 flex flex-col gap-4 px-gutter" data-saved={savedTick}>
        <div className="flex items-center justify-between gap-4">
          <h2 className="section-title">{t("Top Picks for You")}</h2>
          <HeroPager
            count={slides.length}
            active={active}
            onJump={setActive}
            fill={{ ms: ROTATE_MS, running: !paused && inView && visible, onDone: next }}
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
          <div className="flex gap-4 overflow-hidden">
            {Array.from({ length: 7 }).map((_, i) => (
              <div
                key={i}
                className="harbor-loading aspect-[2/3] w-36 shrink-0 rounded-[var(--poster-radius,12px)]"
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function HeroLogo({ title, logo }: { title: string; logo?: string }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [logo]);
  if (logo && !failed) {
    return (
      <img
        src={logo}
        alt={title}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className="max-h-[clamp(110px,10vw,190px)] w-auto max-w-[min(560px,46vw)] object-contain object-left rtl:object-right drop-shadow-[0_6px_24px_rgba(0,0,0,0.55)]"
        style={{
          opacity: loaded ? 1 : 0,
          transition: "opacity 420ms cubic-bezier(0.32, 0.72, 0.24, 1)",
        }}
      />
    );
  }
  return (
    <h1 data-no-translate className="line-clamp-2 font-display text-[clamp(44px,5vw,104px)] font-bold leading-[1.45] text-ink">
      <Kashida>{title}</Kashida>
    </h1>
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
          {t("{year} ceremony", { year: win.year })} · {win.title}
        </div>
      </div>
    </div>
  );
}

function HeroTags({ meta, rating }: { meta: Meta; rating: string | null | undefined }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-field font-medium text-ink">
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
