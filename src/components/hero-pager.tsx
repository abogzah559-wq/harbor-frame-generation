import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";

/** The lines under a banner, one for each picture. `fill` runs along the current one
 *  until its time is over, `end` is what the page puts at the other end of the same line. */
export function HeroPager({
  count,
  active,
  onJump,
  fill,
  end,
  centred = false,
  className = "",
}: {
  count: number;
  active: number;
  onJump: (i: number) => void;
  fill?: { ms: number; running: boolean; onDone: () => void };
  end?: ReactNode;
  centred?: boolean;
  className?: string;
}) {
  const t = useT();
  if (count < 2 && !end) return null;
  return (
    <div className={`flex min-h-10 items-center gap-6 ${className}`}>
      {centred && <div className="flex-1" />}
      <div className="flex">
        {count > 1 &&
          Array.from({ length: count }, (_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onJump(i)}
              aria-label={t("Slide {n}", { n: i + 1 })}
              aria-current={i === active || undefined}
              className={`group/line flex h-10 items-center ${centred ? "px-[5px]" : "pe-2.5"}`}
            >
              <span
                className={`relative h-1 overflow-hidden rounded-full transition-[width,background-color] duration-500 ease-out ${
                  i === active ? (fill ? "w-16 bg-ink/30" : "w-16 bg-ink") : "w-7 bg-ink/30 group-hover/line:bg-ink/60"
                }`}
              >
                {fill && i === active && (
                  // scaled, not resized: the GPU animates it without relaying
                  // out the page every frame, so it moves smoothly
                  <span
                    key={`${active}-${count}`}
                    className="harbor-hero-fill absolute inset-0 rounded-full bg-ink"
                    style={{
                      animation: `harbor-hero-progress ${fill.ms}ms linear forwards`,
                      animationPlayState: fill.running ? "running" : "paused",
                    }}
                    onAnimationEnd={fill.onDone}
                  />
                )}
              </span>
            </button>
          ))}
      </div>
      {(centred || end) && <div className="flex min-w-0 flex-1 justify-end">{end}</div>}
    </div>
  );
}
