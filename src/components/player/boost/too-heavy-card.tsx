import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { useT } from "@/lib/i18n";
import { boostAllowSmaller, boostPlayWithout, useBoost, type TooHeavy } from "@/lib/boost";

/** Long enough to be seen by someone who does not touch the mouse. */
const NEWS_MS = 20_000;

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

/** Asks what to do with a video too heavy for the card. The film goes on behind
 *  it and every key stays the player's: it takes no focus and no Escape. Shown
 *  for a while, then with the controls until it is answered. */
export function TooHeavyCard({ chromeVisible }: { chromeVisible: boolean }) {
  const t = useT();
  const { on, tooHeavy } = useBoost();
  const asking = on && tooHeavy?.ask ? tooHeavy : null;
  const [news, setNews] = useState(false);
  useEffect(() => {
    if (!asking) return;
    setNews(true);
    const id = window.setTimeout(() => setNews(false), NEWS_MS);
    return () => window.clearTimeout(id);
  }, [asking]);

  if (!asking) return null;
  const shown = chromeVisible || news;
  return (
    <div
      role="status"
      data-boost-too-heavy
      // the player itself is laid out left to right
      dir="rtl"
      className={`absolute bottom-44 left-gutter z-30 flex w-[420px] max-w-[calc(100vw-2*var(--spacing-gutter))] flex-col gap-4 rounded-2xl border border-edge bg-elevated/95 p-5 text-ink shadow-[0_24px_60px_-18px_rgba(0,0,0,0.85)] transition-[opacity,visibility] duration-300 ${
        shown ? "pointer-events-auto visible opacity-100" : "pointer-events-none invisible opacity-0"
      }`}
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Sparkles size={18} />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-label font-semibold leading-snug">{tooHeavyText(asking, t)}</span>
          <span className="text-body leading-snug text-ink-muted">
            {t("The video plays without them for now. A smaller size is only for the new frames; the video's own stay at full size.")}
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <button type="button" onClick={() => boostPlayWithout()} className="btn btn-sm h-auto min-h-10 whitespace-normal py-2">
          {t("Play this video without Boost")}
        </button>
        <button type="button" onClick={() => void boostAllowSmaller()} className="btn btn-sm h-auto min-h-10 whitespace-normal py-2">
          {t("Allow a smaller size for new frames only")}
        </button>
      </div>
    </div>
  );
}
