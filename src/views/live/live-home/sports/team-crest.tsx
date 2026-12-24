import { useState } from "react";
import type { SportsSide } from "@/lib/sports/espn";

/** "الهلال" → "ه": the article says nothing about the team. */
function initial(name: string): string {
  return Array.from(name.trim().replace(/^ال(?=\S{2})/, ""))[0]?.toUpperCase() ?? "";
}

/** The team's logo, or a shield with its first letter. Give `className` the size. */
export function TeamCrest({ side, className, letter }: { side: Pick<SportsSide, "name" | "logo">; className: string; letter: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (side.logo && failed !== side.logo)
    return (
      <img
        src={side.logo}
        alt=""
        draggable={false}
        loading="lazy"
        onError={() => setFailed(side.logo)}
        className={`shrink-0 object-contain ${className}`}
      />
    );
  return (
    <span aria-hidden className={`relative flex shrink-0 items-center justify-center text-ink-subtle ${className}`}>
      <svg viewBox="0 0 24 24" className="absolute inset-0 h-full w-full fill-raised stroke-ink-subtle" strokeWidth="1.5">
        <path
          vectorEffect="non-scaling-stroke"
          d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"
        />
      </svg>
      <span className={`relative font-bold leading-none text-ink ${letter}`}>{initial(side.name)}</span>
    </span>
  );
}
