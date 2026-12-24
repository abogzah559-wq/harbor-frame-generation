import { useEffect, useRef, useState, type ReactNode } from "react";
import { useBanner } from "@/lib/use-banner";
import { observe, usePageVisible } from "@/lib/visibility";
import { keepShown, type Slide } from "@/views/home/hero-slides";
import { Hero } from "./hero";
import { HeroPager } from "./hero-pager";

/** How long each slide stays; the active dot fills up over this time. */
const STAY_MS = 13000;
const FULL_HEIGHT = "h-[clamp(620px,88vh,1070px)] rounded-none";
const CARD_HEIGHT = "h-[clamp(660px,74vh,930px)] rounded-xl";
/** Room between two slides that are cards; two full pictures touch. */
const CARD_GAP = 22;

export function HeroCarousel({
  slides: given,
  full = false,
  fullQuality = false,
  tools,
}: {
  slides: Slide[];
  full?: boolean;
  fullQuality?: boolean;
  /** what the page shows at the end of the banner's last line */
  tools?: ReactNode;
}) {
  const [shown, setShown] = useState({ given, slides: given, active: 0 });
  const { slides, active } = shown;
  const banner = useBanner({
    ids: slides.map((s) => s.meta.id),
    active,
    onActive: (i) => setShown((s) => ({ ...s, active: i })),
  });
  // A new list replaces the slides around the one on screen, which stays.
  if (shown.given !== given && !banner.moving && !banner.dragging) {
    setShown({ given, ...keepShown(slides, active, given) });
  }
  const [inViewport, setInViewport] = useState(true);
  const pageVisible = usePageVisible();
  const viewportRef = useRef<HTMLDivElement>(null);
  const empty = slides.length === 0;
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    return observe(el, setInViewport);
  }, [empty]);

  const height = full ? FULL_HEIGHT : CARD_HEIGHT;
  const pager = full ? "absolute inset-x-gutter bottom-[clamp(38px,calc(8vh-18px),74px)]" : "";
  if (empty) {
    return (
      <div className={full ? "relative" : "flex flex-col gap-5"}>
        <div className={`bg-elevated/30 ${height}`} />
        <HeroPager count={0} active={0} onJump={banner.jump} end={tools} centred={!full} className={pager} />
      </div>
    );
  }

  return (
    <div className={full ? "relative" : "flex flex-col gap-5"}>
      <div
        ref={viewportRef}
        {...banner.dragHandlers}
        className={`relative touch-pan-y select-none overflow-hidden ${height} ${
          slides.length < 2 ? "" : banner.dragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        {slides.map((s, i) => {
          const place = banner.placeOf(i);
          if (place === undefined) return null;
          return (
            <div
              key={s.meta.id}
              data-slide={place}
              inert={place !== 0}
              className="absolute inset-0"
              style={banner.slideStyle(i, full ? 0 : CARD_GAP)}
            >
              <Hero
                meta={s.meta}
                rank={s.rank}
                active={place === 0}
                full={full}
                fullQuality={fullQuality}
                onReady={banner.onReady}
              />
            </div>
          );
        })}
      </div>
      <HeroPager
        count={slides.length}
        active={banner.pointed}
        onJump={banner.jump}
        // It keeps running under the mouse (a frozen bar looks like a hang) and
        // only waits while the banner is dragged, off screen or hidden.
        fill={{ ms: STAY_MS, running: inViewport && pageVisible && !banner.dragging && banner.pointed === active, onDone: banner.advance }}
        end={tools}
        centred={!full}
        className={pager}
      />
    </div>
  );
}
