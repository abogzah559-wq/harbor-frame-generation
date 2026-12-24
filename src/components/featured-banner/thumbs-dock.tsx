import { ThumbsDown, ThumbsUp, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { Meta } from "@/lib/cinemeta";
import { trackEvent } from "@/lib/discover/store";
import { getVote, setVote, subscribePrefs, type FeedVote } from "@/lib/feed/preferences";
import { useT } from "@/lib/i18n";
import { useOnboarding } from "@/lib/onboarding";
import { Tooltip } from "@/views/detail/tooltip";

/** Said until it is closed or a thumb is pressed. */
export const THUMBS_HINT = "featured-thumbs";

function profileFromMeta(meta: Meta) {
  const year = meta.releaseInfo ? parseInt(meta.releaseInfo.slice(0, 4), 10) : NaN;
  const decade = Number.isFinite(year) ? `${Math.floor(year / 10) * 10}s` : undefined;
  return {
    cast: [],
    directors: [],
    creators: [],
    genres: meta.genres ?? [],
    keywords: [],
    decade,
  };
}

export function ThumbsDock({ meta }: { meta: Meta }) {
  const t = useT();
  const metaId = meta.id;
  const [vote, setVoteState] = useState<FeedVote | null>(() => getVote(metaId));
  const { isDismissed, dismiss } = useOnboarding();
  const showHint = !isDismissed(THUMBS_HINT);
  useEffect(() => {
    setVoteState(getVote(metaId));
    return subscribePrefs(() => setVoteState(getVote(metaId)));
  }, [metaId]);
  const cast = (v: FeedVote) => {
    const next = vote === v ? null : v;
    setVote(metaId, next);
    if (next === "up") trackEvent(metaId, "vote_up", profileFromMeta(meta));
    else if (next === "down") trackEvent(metaId, "vote_down", profileFromMeta(meta));
    if (showHint) dismiss(THUMBS_HINT);
  };
  return (
    <div
      className="absolute bottom-7 end-8 flex items-center gap-2"
      onClick={(e) => e.stopPropagation()}
    >
      <Tooltip label={t("Show me less like this")}>
        <ThumbButton
          active={vote === "down"}
          accent="negative"
          ariaLabel={t("Show me less like this")}
          onClick={(e) => {
            e.stopPropagation();
            cast("down");
          }}
        >
          <ThumbsDown size={18} />
        </ThumbButton>
      </Tooltip>
      <div className="relative inline-flex">
        <Tooltip label={t("Show me more like this")}>
          <ThumbButton
            active={vote === "up"}
            accent="positive"
            ariaLabel={t("Show me more like this")}
            onClick={(e) => {
              e.stopPropagation();
              cast("up");
            }}
          >
            <ThumbsUp size={18} />
          </ThumbButton>
        </Tooltip>
        {showHint && <ThumbsHint onDismiss={() => dismiss(THUMBS_HINT)} />}
      </div>
    </div>
  );
}

function ThumbsHint({ onDismiss }: { onDismiss: () => void }) {
  const t = useT();
  return (
    <div className="pointer-events-none absolute bottom-full end-0 z-30 mb-3 flex w-[min(320px,44cqw)] justify-end">
      <div className="pointer-events-auto animate-nudge-in relative flex w-full items-start gap-3 rounded-lg border border-edge bg-elevated px-4 py-3.5 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.65)]">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <p className="text-label font-semibold text-ink">{t("Tune your recommendations")}</p>
          <p className="text-body text-ink-muted">
            {t("Thumbs down hides this title from Featured. Thumbs up helps surface similar picks.")}
          </p>
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDismiss();
          }}
          aria-label={t("Dismiss")}
          className="-me-1 -mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-subtle transition-colors hover:bg-raised hover:text-ink"
        >
          <X size={16} />
        </button>
        <div className="absolute bottom-0 end-4 -mb-1.5 h-3 w-3 rotate-45 border-b border-s border-edge bg-elevated" />
      </div>
    </div>
  );
}

function ThumbButton({
  active,
  accent,
  ariaLabel,
  onClick,
  children,
}: {
  active: boolean;
  accent: "positive" | "negative";
  ariaLabel: string;
  onClick: (e: React.MouseEvent) => void;
  children: React.ReactNode;
}) {
  const activeClass =
    accent === "positive"
      ? "border-emerald-400/60 bg-emerald-400/15 text-emerald-300"
      : "border-rose-400/60 bg-rose-400/15 text-rose-300";
  return (
    <button
      type="button"
      onClick={onClick}
      onPointerDown={(e) => e.stopPropagation()}
      aria-label={ariaLabel}
      aria-pressed={active}
      className={`flex h-11 w-11 items-center justify-center rounded-full border transition-colors duration-200 ${
        active
          ? activeClass
          : "border-edge-soft/70 bg-canvas/55 text-ink/85 hover:bg-canvas/80 hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}
