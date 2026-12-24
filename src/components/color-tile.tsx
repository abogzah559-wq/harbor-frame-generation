import type { Meta } from "@/lib/cinemeta";
import { rpdbPoster } from "@/lib/providers/rpdb";
import { useSettings } from "@/lib/settings";
import { FitText } from "./fit-text";
import { Poster } from "./poster";
import { TileCard } from "./tile-card";

export type TileColors = { from: string; to: string; ink: string };

/** A tile in a colour of its own over three pictures (genres, languages). */
export function ColorTile({
  name,
  mark,
  colors: { from, to, ink },
  titles,
  onClick,
}: {
  name: string;
  /** large and faint in the corner */
  mark?: string;
  colors: TileColors;
  /** the first three with a picture are shown */
  titles: Meta[];
  onClick: () => void;
}) {
  const { settings } = useSettings();
  const shown = titles.filter((m) => m.background).slice(0, 3);
  return (
    <TileCard shape="low" onClick={onClick} faceClassName="" faceStyle={{ backgroundImage: `linear-gradient(150deg, ${from}, ${to})` }}>
      <span aria-hidden className="absolute inset-0 grid grid-cols-3">
        {shown.map((m, i) => (
          <span key={m.id} className="relative block overflow-hidden" style={{ transform: `skewX(-8deg) translateX(${(i - 1) * 6}px)` }}>
            <Poster
              src={rpdbPoster(settings.rpdbKey, m.id, m.background ?? m.poster)}
              seed={m.id}
              ratio="landscape"
              className="absolute inset-0 rounded-none [transform:skewX(8deg)_scale(1.4)]"
            />
          </span>
        ))}
      </span>
      <span
        aria-hidden
        className="absolute inset-0"
        style={{
          background: `linear-gradient(150deg, ${from} 0%, oklch(from ${from} l c h / 0.55) 62%, oklch(from ${to} l c h / 0.88) 100%)`,
          mixBlendMode: "multiply",
        }}
      />
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/2" style={{ background: `linear-gradient(to bottom, transparent, ${to})` }} />
      {mark && (
        <span
          aria-hidden
          className="pointer-events-none absolute end-4 top-3 select-none font-display text-page font-medium leading-none opacity-25"
          style={{ color: ink }}
        >
          {mark}
        </span>
      )}
      <span className="harbor-tile-title absolute inset-x-5 bottom-4 block" style={{ color: ink }}>
        <FitText as="h3" className="font-display text-display font-medium leading-[1.35] tracking-tight drop-shadow-[0_2px_18px_rgba(0,0,0,0.4)]">
          {name}
        </FitText>
      </span>
    </TileCard>
  );
}
