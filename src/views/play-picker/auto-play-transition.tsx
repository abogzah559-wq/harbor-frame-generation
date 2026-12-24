import { useEffect, useState } from "react";
import { HarborLoader } from "@/components/harbor-loader";
import type { Meta } from "@/lib/cinemeta";
import { consumeRecentStubEvent } from "@/lib/dead-streams";
import { type PlayEpisode } from "@/lib/view";
import { LoaderTitle } from "@/components/loader-title";
import { WaitingBackdrop } from "@/components/waiting-backdrop";
import { t } from "@/lib/i18n";

export function AutoPlayTransition({
  meta,
  episode,
  resolving,
  attemptIdx,
  onCancel,
  download = false,
}: {
  meta: Meta;
  episode?: PlayEpisode;
  resolving: boolean;
  attemptIdx?: number;
  onCancel: () => void;
  download?: boolean;
}) {
  void resolving;
  const [stubNotice, setStubNotice] = useState<string | null>(null);
  useEffect(() => {
    const ev = consumeRecentStubEvent(8000);
    if (!ev) return;
    setStubNotice(t("Last source wasn't actually cached on your debrid yet. Trying another."));
    const timer = window.setTimeout(() => setStubNotice(null), 6000);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <main className="fixed inset-0 z-[120] overflow-hidden">
      <div data-tauri-drag-region className="absolute inset-x-0 top-0 z-20 h-16" />
      <WaitingBackdrop meta={meta} still={episode?.still} />
      <div className="relative flex h-full flex-col items-center justify-center gap-7 px-8 text-center">
        <LoaderTitle meta={meta} episode={episode} />
        <HarborLoader
          size="md"
          caption={
            download
              ? t("Preparing download")
              : attemptIdx && attemptIdx > 0
                ? t("Trying source {n}", { n: attemptIdx + 1 })
                : t("Connecting")
          }
        />
        {stubNotice && (
          <p className="max-w-md text-label leading-relaxed text-amber-200/80">
            {stubNotice}
          </p>
        )}
      </div>
      <button
        onClick={onCancel}
        className="btn btn-glass absolute inset-x-0 bottom-10 z-10 mx-auto w-fit"
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
          <path
            d="M3.5 3.5l7 7M10.5 3.5l-7 7"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>
        {t("Cancel")}
      </button>
    </main>
  );
}
