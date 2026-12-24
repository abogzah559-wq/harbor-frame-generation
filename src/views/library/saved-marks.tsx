import { Bookmark } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { emitListToast } from "@/components/lists/list-toast";
import { activeProfileId } from "@/lib/active-profile-id";
import { useT } from "@/lib/i18n";
import { removeFromWatchlist, subscribeWatchlist, watchlistHas } from "@/lib/watchlist";
import type { WatchlistMerged } from "./shared";

const MANY = 5;
/** Asked once per profile: from then on what is saved was saved by the user. */
const answeredKey = () => `harbor.saved-marks.answered.${activeProfileId()}`;

/** Marking episodes as watched used to save their title as well, so a history can
 *  be full of saved marks nobody put there. They look the same as real ones, so
 *  taking them off is left to the user. */
export function SavedMarks({ entries }: { entries: WatchlistMerged[] }) {
  const t = useT();
  const [step, setStep] = useState<"offer" | "ask" | "running" | "failed">("offer");
  const [answered, setAnswered] = useState(() => localStorage.getItem(answeredKey()) !== null);
  const [change, setChange] = useState(0);
  useEffect(() => subscribeWatchlist(() => setChange((n) => n + 1)), []);
  const marked = useMemo(
    () => entries.filter((e) => watchlistHas(e.meta.id)),
    // `change`: the watchlist is not a value of this component.
    [entries, change],
  );
  const many = marked.length >= MANY && marked.length * 3 >= entries.length;
  if (step !== "running" && (marked.length === 0 || (step === "offer" && (answered || !many)))) return null;

  const answer = () => {
    try {
      localStorage.setItem(answeredKey(), "1");
    } catch {}
    setAnswered(true);
  };

  const run = async () => {
    setStep("running");
    const done = await removeFromWatchlist(marked.map((e) => e.meta));
    setStep(done ? "offer" : "failed");
    if (!done) return;
    answer();
    emitListToast(t("Your history is no longer in the watchlist"));
  };

  const text = {
    offer: t("{n} titles in your history are marked as saved in the watchlist.", { n: marked.length }),
    ask: t(
      "All of them stay in your history, and each one goes on from where you stopped. What you haven't watched yet stays in the watchlist. Any of these you saved yourself are taken off it too.",
    ),
    running: t("Taking them off the watchlist…"),
    failed: t("Not all of them could be taken off: {n} titles are still saved. Check your connection and try again.", {
      n: marked.length,
    }),
  }[step];

  return (
    <div
      data-saved-marks={step}
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-edge-soft bg-elevated/40 px-4 py-3"
    >
      <Bookmark size={18} strokeWidth={2} className="shrink-0 text-ink-muted" />
      <div role="status" className="min-w-[260px] flex-1">
        {step === "ask" && (
          <p className="text-label font-semibold text-ink">
            {t("Take {n} titles off the watchlist?", { n: marked.length })}
          </p>
        )}
        <p className="text-body leading-relaxed text-ink-muted">{text}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {step === "offer" && (
          <>
            <button type="button" onClick={answer} className="btn btn-sm btn-quiet">
              {t("Keep them")}
            </button>
            <button type="button" onClick={() => setStep("ask")} className="btn btn-sm">
              {t("Take them all off")}
            </button>
          </>
        )}
        {step === "ask" && (
          <>
            <button type="button" autoFocus onClick={() => setStep("offer")} className="btn btn-sm btn-quiet">
              {t("Cancel")}
            </button>
            <button type="button" onClick={() => void run()} className="btn btn-sm btn-primary">
              {t("Yes, take them off")}
            </button>
          </>
        )}
        {step === "failed" && (
          <button type="button" onClick={() => void run()} className="btn btn-sm btn-primary">
            {t("Try again")}
          </button>
        )}
      </div>
    </div>
  );
}
