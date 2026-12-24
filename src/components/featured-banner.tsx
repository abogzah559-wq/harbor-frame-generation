import { t } from "@/lib/i18n";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PageHeader } from "@/components/page-header";
import { HeroPager } from "@/components/hero-pager";
import type { Meta } from "@/lib/cinemeta";
import { useBanner } from "@/lib/use-banner";
import { observe, usePageVisible } from "@/lib/visibility";
import { BigCardStack } from "./featured-banner/big-card-stack";
import { Lightbox } from "./featured-banner/lightbox";
import { SidePanel } from "./featured-banner/side-panel";
import type { LightboxState } from "./featured-banner/types";

const ROTATE_MS = 14000;

export function FeaturedBanner({ items, tools }: { items: Meta[]; /** what the page shows at the end of the banner's last line */ tools?: ReactNode }) {
  const [at, setActive] = useState(0);
  const active = at < items.length ? at : 0;
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(true);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const visible = usePageVisible();
  const ref = useRef<HTMLDivElement>(null);
  const banner = useBanner({ ids: items.map((m) => m.id), active, onActive: setActive });
  const empty = items.length === 0;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return observe(el, setInView);
  }, [empty]);

  const { advance, dragging } = banner;
  const next = useRef(advance);
  next.current = advance;
  useEffect(() => {
    if (paused || dragging || lightbox || !inView || !visible || items.length < 2) return;
    const timer = setInterval(() => next.current(), ROTATE_MS);
    return () => clearInterval(timer);
  }, [active, paused, dragging, lightbox, inView, visible, items.length]);

  if (empty) return <BannerSkeleton tools={tools} />;

  return (
    <section
      ref={ref}
      className="flex flex-col gap-3"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <Heading />

      <div className={GRID}>
        <BigCardStack items={items} banner={banner} />
        <SidePanel
          meta={items[active]}
          activeIndex={active}
          total={items.length}
          onOpenLightbox={setLightbox}
        />
      </div>

      <HeroPager count={items.length} active={banner.pointed} onJump={banner.jump} end={tools} />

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
        <div className="min-h-[clamp(420px,54vh,660px)] rounded-xl bg-elevated/30" />
        <div className="rounded-xl bg-elevated/30" />
      </div>
      <HeroPager count={0} active={0} onJump={() => {}} end={tools} />
    </section>
  );
}
