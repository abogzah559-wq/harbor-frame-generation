import type { Meta } from "@/lib/cinemeta";

/** `position`: the title's place among this week's most watched, when it is near the top. */
export type Slide = { meta: Meta; rank: { label: string; position?: number } };

/** What makes a list of slides a new one: its titles, and how each is shown large. */
export const saysOf = (slides: Slide[]): string =>
  slides.map(({ meta: m, rank }) => [m.id, m.name, m.background, m.description, rank.position].join("\t")).join("\n");

/**
 * The new slides without moving the one on screen: it keeps its place, its
 * picture and its name, and only gains a story when it had none.
 * Everything the viewer cannot see is replaced.
 */
export function keepShown(prev: Slide[], active: number, next: Slide[]): { slides: Slide[]; active: number } {
  const shown = prev[active];
  if (!shown || next.length === 0) return { slides: next, active: 0 };
  const same = next.find((s) => s.meta.id === shown.meta.id);
  const kept: Slide = same
    ? {
        rank: same.rank,
        meta: {
          ...same.meta,
          name: shown.meta.name,
          background: shown.meta.background ?? same.meta.background,
          description: shown.meta.description || same.meta.description,
        },
      }
    : shown;
  const others = next.filter((s) => s.meta.id !== shown.meta.id).slice(0, Math.max(1, next.length - 1));
  const at = Math.min(active, others.length);
  return { slides: [...others.slice(0, at), kept, ...others.slice(at)], active: at };
}
