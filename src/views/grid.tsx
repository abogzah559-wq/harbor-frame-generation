import { ArrowLeft } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { BackToTop } from "@/components/back-to-top";
import { FitText } from "@/components/fit-text";
import { PageBanner, UNDER_BANNER } from "@/components/page-banner";
import { PickCard } from "@/components/pick-card";
import { Picture, PictureImg } from "@/components/picture";
import { Row } from "@/components/row";
import { RowSkeleton } from "@/components/row-skeleton";
import { SurpriseButton } from "@/components/surprise-button";
import { PlateName } from "@/components/title-plate";
import { hasBackdrop, useTitleArt } from "@/lib/anime-art";
import { usePages } from "@/lib/feed/pages";
import { useT } from "@/lib/i18n";
import { errorText } from "@/lib/i18n/errors";
import { useFolderLogo } from "@/lib/nuvio/logos";
import { useSettings } from "@/lib/settings";
import { layoutHasGlobalBack } from "@/lib/theme";
import { useScrollMemory, useView, type GridSpec, type GridTab } from "@/lib/view";
import { ahead, useNear } from "@/lib/visibility";

export function GridView({ grid }: { grid: GridSpec }) {
  return grid.tabs?.length ? <FolderRowsView grid={grid} tabs={grid.tabs} /> : <GridPane grid={grid} />;
}

/** A collection folder with several catalogs: a header, then one row for each,
 *  loaded when it is near the screen. */
function FolderRowsView({ grid, tabs }: { grid: GridSpec; tabs: GridTab[] }) {
  const { openGrid } = useView();
  const scrollRef = useRef<HTMLElement>(null);
  useScrollMemory(`folder:${grid.title}`, scrollRef);
  return (
    <GridPage scrollRef={scrollRef}>
      <PictureHeader grid={grid} picture={grid.backdrop} />
      <div className={`flex w-full flex-col gap-10 px-gutter pb-24 ${UNDER_BANNER}`}>
        {tabs.map((tab, i) => (
          <FolderRow
            key={tab.title}
            tab={tab}
            eager={i < 2}
            onViewAll={(initial) => openGrid({ title: `${grid.title} · ${tab.title}`, id: tab.id, fetcher: tab.fetcher, initial })}
          />
        ))}
      </div>
    </GridPage>
  );
}

function GridPage({ scrollRef, children }: { scrollRef: RefObject<HTMLElement | null>; children: ReactNode }) {
  return (
    <main ref={scrollRef} className="absolute inset-0 z-30 overflow-y-auto bg-canvas">
      {children}
      <BackToTop scrollRef={scrollRef} />
    </main>
  );
}

function BackButton({ className = "" }: { className?: string }) {
  const { goBack } = useView();
  const t = useT();
  if (layoutHasGlobalBack()) return null;
  return (
    <button onClick={goBack} aria-label={t("Back")} className={`btn btn-icon ${className}`}>
      <ArrowLeft size={18} strokeWidth={2.2} className="dir-icon" />
    </button>
  );
}

/** A page with a picture of its own has it as large as the front page. A plain
 *  list has the picture of its first title, lower, so that the list is in sight. */
function PictureHeader({ grid, picture, poster, note }: { grid: GridSpec; picture?: string; poster?: string; note?: string }) {
  const { settings } = useSettings();
  const ref = useRef<HTMLElement>(null);
  const logo = useFolderLogo(settings.tmdbKey, { titleLogoUrl: grid.logo, logo: grid.folderLogo }, ref);
  const [noLogo, setNoLogo] = useState(false);
  const back = <BackButton className="btn-glass absolute start-12 top-24" />;
  const name =
    logo?.url && !noLogo ? (
      <PictureImg
        src={logo.url}
        alt={grid.title}
        onFail={() => setNoLogo(true)}
        className="max-h-[clamp(96px,10vw,190px)] max-w-[min(560px,46vw)] object-contain object-left drop-shadow-[0_6px_24px_rgba(0,0,0,0.65)] rtl:object-right"
        style={logo.dark ? { filter: "brightness(0) invert(1)" } : undefined}
      />
    ) : (
      <PlateName>{grid.title}</PlateName>
    );
  const lists = grid.tabs?.map((tab) => tab.fetcher) ?? [grid.fetcher];
  if (!grid.backdrop && !grid.tabs) return (
    <PageBanner ref={ref} low owner={grid.title} sources={[picture]} poster={poster} corner={back}>
      {name}
      {note && <p className="mt-2 text-field text-ink-muted">{note}</p>}
    </PageBanner>
  );
  return (
    <PageBanner ref={ref} owner={grid.title} sources={[picture, grid.spareBackdrop]} preview={grid.spareBackdrop} poster={poster} corner={back}>
      {name}
      <p className="mt-2 min-h-[1.6em] text-field font-medium text-ink-muted">{note ?? grid.tabs?.map((tab) => tab.title).slice(0, 4).join(" · ")}</p>
      <SurpriseButton lists={lists} className="mt-6" />
    </PageBanner>
  );
}

function FolderRow({ tab, eager, onViewAll }: { tab: GridTab; eager: boolean; onViewAll: (initial: GridSpec["initial"]) => void }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const near = useNear(ref);
  const { metas, more, error, next } = usePages({ id: tab.id, fetcher: tab.fetcher, active: eager || near });

  // A catalog that turned out empty is left out instead of showing a blank row.
  if (metas?.length === 0 && !error) return null;
  return (
    <div ref={ref} className="min-h-[300px]">
      {metas === null ? (
        <RowSkeleton title={tab.title} min={170} />
      ) : metas.length === 0 ? (
        <p className="empty-note">
          {tab.title}: {t("Nothing here yet.")} ({errorText(error!)})
        </p>
      ) : (
        <Row title={tab.title} min={170} arrowsAlways onEndReached={more ? next : undefined} onViewAll={() => onViewAll(metas)}>
          {metas.map((m) => (
            <PickCard key={m.id} meta={m} />
          ))}
        </Row>
      )}
    </div>
  );
}

const NO_TITLE = { id: "" };

function GridPane({ grid }: { grid: GridSpec }) {
  const t = useT();
  const scrollRef = useRef<HTMLElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const { metas: found, page, more, error, next } = usePages(grid);
  const metas = found ?? [];
  useScrollMemory(`grid:${grid.title}`, scrollRef);

  useEffect(() => {
    const end = endRef.current;
    if (!end || page === 0) return;
    const io = new IntersectionObserver((seen) => seen.some((e) => e.isIntersecting) && void next(), ahead(900));
    io.observe(end);
    return () => io.disconnect();
  }, [page, more, next]);

  const kids = grid.kidsHero;
  // The page has the picture of its first title when it has none of its own.
  const lead = useTitleArt((!grid.backdrop && metas.find(hasBackdrop)) || NO_TITLE);
  const picture = grid.backdrop ?? lead.backdrop?.replace("/t/p/w780/", "/t/p/w1280/");
  const count = found?.length ? t("{n} titles", { n: metas.length }) : " ";
  return (
    <GridPage scrollRef={scrollRef}>
      {kids ? (
        <section className="relative h-[round(66vh,4px)] min-h-[460px] w-full overflow-hidden">
          <div className={`absolute inset-0 bg-gradient-to-br ${kids.grad}`} />
          {picture && <Picture owner={kids.name} sources={[picture]} />}
          <div className={`pointer-events-none absolute inset-0 bg-gradient-to-tr ${kids.grad} opacity-25 mix-blend-overlay`} />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-canvas via-canvas/35 to-transparent" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r rtl:bg-gradient-to-l from-black/45 via-black/10 to-transparent" />
          <img
            src={kids.art}
            alt=""
            draggable={false}
            className="pointer-events-none absolute bottom-0 end-0 h-[56%] w-auto max-w-[30%] object-contain object-bottom drop-shadow-[0_14px_28px_rgba(0,0,0,0.4)]"
          />
          <div className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-2 px-gutter pb-9">
            <FitText as="h1" lines={2} min={0.55} data-no-translate className="max-w-[62%] font-display text-[clamp(46px,7vw,88px)] font-extrabold leading-[1.2] tracking-tight text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.7)]">
              {kids.name}
            </FitText>
            <p className="text-heading font-extrabold text-white/95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">{count}</p>
          </div>
        </section>
      ) : (
        <PictureHeader grid={grid} picture={picture} poster={lead.settled ? metas.find((m) => m.poster)?.poster : undefined} note={count} />
      )}
      <div className="flex w-full flex-col gap-8 px-gutter pb-24 pt-5">
        {found?.length !== 0 && (
          <div className="poster-grid">
            {found
              ? found.map((m) => <PickCard key={m.id} meta={m} kids={!!kids} />)
              : Array.from({ length: 12 }, (_, i) => <div key={i} className="harbor-loading aspect-[2/3] rounded-[var(--poster-radius,12px)]" />)}
          </div>
        )}
        {more && <div ref={endRef} className="h-24" />}
        {found?.length === 0 &&
          (kids ? (
            <div className="flex flex-col items-center gap-3 py-24 text-center">
              <img src="/kids/doodles/lilpurpocto.png" alt="" draggable={false} className="h-20 w-auto opacity-80" />
              <p className="font-display text-title font-bold text-[#0e3a43]">{t("Nothing here yet!")}</p>
            </div>
          ) : (
            <p className="empty-note py-20 text-center">
              {t("Nothing here yet.")} {error && `(${errorText(error)})`}
            </p>
          ))}
      </div>
    </GridPage>
  );
}
