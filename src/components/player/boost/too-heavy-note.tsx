import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { useT } from "@/lib/i18n";
import { NOTE_MS, useBoost, type TooHeavy } from "@/lib/boost";

type T = ReturnType<typeof useT>;

/** What is wrong, with the user's own limit when it is that which says no. */
export function tooHeavyText(h: TooHeavy, t: T): string {
  if (h.speed) return t("At this speed the video needs more frames than your card can make, so it plays without new ones.");
  const what = h.height
    ? t("Your graphics card can't generate frames at {h}p.", { h: h.height })
    : t("Your graphics card can't generate frames at this file's resolution.");
  if (h.gpu <= h.limit || h.gpu >= 100) return what;
  return `${what} ${t("It needs about {n}% of the card, and your limit is {limit}%.", { n: h.gpu, limit: h.limit })}`;
}

/** Says once that a film is too heavy for new frames, and goes: it does not come
 *  back with the controls, and there is nothing to press. What can be done about
 *  it is in Boost's settings. `playing`: the picture can be seen. */
export function TooHeavyNote({ playing }: { playing: boolean }) {
  const t = useT();
  const { on, tooHeavy } = useBoost();
  const heavy = on && !!tooHeavy?.ask;
  const [told, setTold] = useState(false);
  const [text, setText] = useState("");
  const showing = heavy && playing && !told;
  useEffect(() => {
    if (!heavy) setTold(false); // another film that is too heavy is told again
  }, [heavy]);
  useEffect(() => {
    if (!showing || !tooHeavy) return;
    setText(tooHeavyText(tooHeavy, t));
    const id = window.setTimeout(() => setTold(true), NOTE_MS);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showing]);

  if (!text) return null;
  return (
    <div
      role="status"
      data-boost-note={showing || undefined}
      // the player itself is laid out left to right
      dir="rtl"
      className={`pointer-events-none absolute left-1/2 top-[8.5rem] z-10 flex w-max max-w-[min(34rem,calc(100vw-2*var(--spacing-gutter)))] -translate-x-1/2 items-center gap-3 rounded-2xl border border-edge-soft bg-canvas/85 px-4 py-3 text-ink shadow-[0_18px_48px_-20px_rgba(0,0,0,0.8)] transition-[opacity,translate,visibility] duration-300 ease-out ${
        showing ? "visible translate-y-0 opacity-100" : "invisible -translate-y-2 opacity-0"
      }`}
    >
      <Sparkles size={18} className="shrink-0 text-accent" />
      <span className="flex min-w-0 flex-col">
        <span className="text-label font-semibold leading-snug">{text}</span>
        <span className="text-body leading-snug text-ink-muted">{t("The film plays without them. You can change that in Boost's settings.")}</span>
      </span>
    </div>
  );
}
