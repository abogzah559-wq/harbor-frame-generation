import { FULL_BANNER } from "@/components/page-banner";
import type { ReactNode } from "react";
import { useInSight } from "@/lib/visibility";
import type { Slide } from "@/views/home/hero-slides";
import { Hero } from "./hero";
import { HeroPager } from "./hero-pager";
import { BannerSkeleton } from "./banner-skeleton";
import { useSteadyBanner } from "./use-steady-banner";

/** How long each slide stays; the active dot fills up over this time. */
const STAY_MS = 13000;
const FULL_HEIGHT = `${FULL_BANNER} rounded-none`;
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
  const { slides, active, banner } = useSteadyBanner(given);
  const { ref, inSight } = useInSight();
  const empty = slides.length === 0;

  const height = full ? FULL_HEIGHT : CARD_HEIGHT;
  const pager = full ? "absolute inset-x-gutter bottom-[clamp(38px,calc(8vh-18px),74px)]" : "";
  if (empty) {
    return (
      <div className={full ? "relative" : "flex flex-col gap-5"}>
        <div className={`flex items-end bg-elevated/30 ${height} ${full ? "px-gutter pb-[clamp(104px,13vh,150px)]" : "p-14"}`}>
          <BannerSkeleton />
        </div>
        <HeroPager count={0} active={0} onJump={banner.jump} end={tools} centred={!full} className={pager} />
      </div>
    );
  }

  return (
    <div className={full ? "relative" : "flex flex-col gap-5"}>
      <div
        ref={ref}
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
        fill={{ ms: STAY_MS, running: inSight && !banner.dragging && banner.pointed === active, onDone: banner.advance }}
        end={tools}
        centred={!full}
        className={pager}
      />
    </div>
  );
}
