import { t } from "@/lib/i18n";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PageHeader } from "@/components/page-header";
import { HeroPager } from "@/components/hero-pager";
import type { Meta } from "@/lib/cinemeta";
import { observe, usePageVisible } from "@/lib/visibility";
import { BigCardStack } from "./featured-banner/big-card-stack";
import { Lightbox } from "./featured-banner/lightbox";
import { SidePanel } from "./featured-banner/side-panel";
import type { LightboxState } from "./featured-banner/types";

const ROTATE_MS = 14000;

export function FeaturedBanner({ items, tools }: { items: Meta[]; /** what the page shows at the end of the banner's last line */ tools?: ReactNode }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(true);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const visible = usePageVisible();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return observe(el, setInView);
  }, []);

  useEffect(() => {
    if (paused || lightbox || !inView || !visible || items.length < 2) return;
    const id = setInterval(() => setActive((i) => (i + 1) % items.length), ROTATE_MS);
    return () => clearInterval(id);
  }, [paused, lightbox, inView, visible, items.length]);

  useEffect(() => {
    if (active >= items.length && items.length > 0) setActive(items.length - 1);
  }, [items.length, active]);

  if (items.length === 0) return <BannerSkeleton tools={tools} />;

  const safeActive = Math.min(active, items.length - 1);
  const current = items[safeActive];

  const goPrev = () => setActive((i) => (i - 1 + items.length) % items.length);
  const goNext = () => setActive((i) => (i + 1) % items.length);

  return (
    <section
      ref={ref}
      className="flex flex-col gap-3"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <Heading />

      <div className={GRID}>
        <BigCardStack items={items} active={safeActive} onPrev={goPrev} onNext={goNext} />
        <SidePanel
          meta={current}
          activeIndex={safeActive}
          total={items.length}
          onOpenLightbox={setLightbox}
        />
      </div>

      <HeroPager count={items.length} active={safeActive} onJump={setActive} end={tools} />

      {lightbox && (
        <Lightbox
          images={lightbox.images}
          startIndex={lightbox.startIndex}
          title={lightbox.title}
          onClose={() => setLightbox(null)}
        />
      )}
    </section>
  );
}

const GRID = "grid grid-cols-[minmax(0,1fr)_clamp(280px,20vw,440px)] gap-5";

function Heading() {
  return (
    <div className="mb-3">
      <PageHeader title={t("Featured & Recommended")} />
    </div>
  );
}

function BannerSkeleton({ tools }: { tools?: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <Heading />
      <div className={GRID}>
        <div className="harbor-loading min-h-[clamp(420px,54vh,760px)] rounded-xl" />
        <div className="harbor-loading rounded-xl" />
      </div>
      <HeroPager count={0} active={0} onJump={() => {}} end={tools} />
    </section>
  );
}
