import { useState } from "react";
import type { Meta } from "@/lib/cinemeta";
import { useBanner, type Banner } from "@/lib/use-banner";
import { keepShown, saysOf } from "@/views/home/hero-slides";

/** A banner whose list arrives bit by bit: a new list replaces the slides around
 *  the one on screen, which stays. */
export function useSteadyBanner<S extends { meta: Meta }>(given: S[]): { slides: S[]; active: number; banner: Banner } {
  const told = saysOf(given);
  const [shown, setShown] = useState({ told, slides: given, active: 0 });
  const { slides, active } = shown;
  const banner = useBanner({
    ids: slides.map((s) => s.meta.id),
    active,
    onActive: (i) => setShown((s) => ({ ...s, active: i })),
  });
  if (shown.told !== told && !banner.moving && !banner.dragging) {
    setShown({ told, ...keepShown(slides, active, given) });
  }
  return { slides, active, banner };
}
