import { Check } from "lucide-react";
import { ServiceLogo } from "@/components/service-logo";
import { useT } from "@/lib/i18n";
import { SERVICES } from "@/lib/providers/streaming";
import { useSettings, type StreamingService } from "@/lib/settings";
import { StepHeading } from "./step-heading";

export function StreamingStep() {
  const { settings, toggleStreaming } = useSettings();
  const t = useT();
  const tmdbReady = !!settings.tmdbKey;
  return (
    <div className="flex flex-col gap-8">
      <StepHeading about={t("Streaming")} title={t("Pick what you actually use")}>
        {t(
          "Harbor pulls the most popular titles each service has right now. Toggle off anything you don't subscribe to.",
        )}
      </StepHeading>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {(Object.keys(SERVICES) as StreamingService[]).map((svc) => {
          const on = settings.streaming[svc];
          return (
            <button
              key={svc}
              onClick={() => toggleStreaming(svc)}
              aria-pressed={on}
              className={`relative flex h-[clamp(88px,7vw,140px)] items-center justify-center overflow-hidden rounded-lg border px-7 transition-colors ${
                on
                  ? "border-ink bg-raised"
                  : "border-edge-soft bg-surface hover:bg-elevated [&_img]:opacity-45"
              }`}
            >
              <ServiceLogo service={svc} height={22} />
              {on && (
                <span className="absolute end-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-ink">
                  <Check size={12} strokeWidth={3} className="text-canvas" />
                </span>
              )}
            </button>
          );
        })}
      </div>
      {!tmdbReady && (
        <p className="text-label text-ink-muted">
          {t("These rails activate once a TMDB key is set. You can come back to this anytime in Settings.")}
        </p>
      )}
    </div>
  );
}
