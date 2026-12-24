import type { CSSProperties } from "react";

type Doodle = {
  src: string;
  /** From the top of the page, in percent of its height. */
  top: number;
  w: number;
  rot: number;
  op: number;
  flip?: boolean;
} & ({ side: "left" | "right" } | { left: number });

/** At the sides they stay in the page's margin, away from names and posters. */
const DOODLES: Doodle[] = [
  { src: "bubbles", top: 16, side: "left", w: 50, rot: -4, op: 0.9 },
  { src: "liloctored", top: 29, side: "left", w: 60, rot: -8, op: 0.9 },
  { src: "lilwhitestar", top: 33, side: "right", w: 28, rot: 0, op: 0.8 },
  { src: "lilpurplestar", top: 45, side: "left", w: 24, rot: 0, op: 0.8 },
  { src: "lilbluewhale", top: 49, side: "right", w: 66, rot: 6, op: 0.9, flip: true },
  { src: "stardots", top: 58, side: "left", w: 40, rot: -6, op: 0.88 },
  { src: "lilorangestar2", top: 64, side: "right", w: 24, rot: 0, op: 0.8 },
  { src: "lilpurpocto", top: 75, side: "right", w: 58, rot: 8, op: 0.9 },
  { src: "lilwhitestar2", top: 79, side: "left", w: 22, rot: 0, op: 0.78 },
  { src: "lilwhale1", top: 94, side: "left", w: 62, rot: 4, op: 0.9 },
  { src: "lilwhitestar", top: 95, side: "right", w: 26, rot: 0, op: 0.8 },
  { src: "lilwhitestar2", top: 30, left: 48, w: 20, rot: 0, op: 0.72 },
  { src: "lilorangestar2", top: 39, left: 61, w: 22, rot: 0, op: 0.72 },
  { src: "lilpurplestar", top: 47, left: 36, w: 22, rot: 0, op: 0.7 },
  { src: "lilwhitestar", top: 56, left: 53, w: 22, rot: 0, op: 0.72 },
  { src: "lilwhitestar2", top: 63, left: 31, w: 20, rot: 0, op: 0.68 },
  { src: "lilorangestar2", top: 71, left: 58, w: 22, rot: 0, op: 0.72 },
  { src: "lilpurplestar", top: 80, left: 44, w: 22, rot: 0, op: 0.7 },
  { src: "lilwhitestar", top: 87, left: 35, w: 22, rot: 0, op: 0.7 },
];

function place(d: Doodle): CSSProperties {
  if ("left" in d) return { left: `${d.left}%`, width: `${d.w}px` };
  const width = `min(${d.w}px, var(--spacing-gutter) * 0.72)`;
  return { [d.side]: `calc((var(--spacing-gutter) - ${width}) / 2)`, width };
}

export function KidsDoodles() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      {DOODLES.map((d, i) => (
        <img
          key={i}
          src={`/kids/doodles/${d.src}.png`}
          alt=""
          draggable={false}
          style={{
            ...place(d),
            top: `${d.top}%`,
            transform: `${d.flip ? "scaleX(-1) " : ""}rotate(${d.rot}deg)`,
            opacity: d.op,
          }}
          className="absolute"
        />
      ))}
    </div>
  );
}
