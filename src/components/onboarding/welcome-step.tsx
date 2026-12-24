import { HarborMark } from "@/components/icons/harbor-mark";
import { HarborWordmark } from "@/components/icons/harbor-wordmark";
import { useT } from "@/lib/i18n";

export function WelcomeStep() {
  const t = useT();
  return (
    <div className="flex flex-col gap-12">
      <div className="flex flex-col gap-4">
        <h1 className="flex items-center gap-5 font-display text-[clamp(64px,6.4vw,130px)] font-bold leading-[1.3] text-ink">
          <HarborMark className="h-[1em] w-[1em] shrink-0" />
          <HarborWordmark />
        </h1>
        <p className="max-w-[56ch] text-balance text-title leading-[1.7] text-ink-muted">
          {t(
            "A client for the Stremio protocol. Two minutes to set up; most of it optional. You stay in control of every key.",
          )}
        </p>
      </div>
      <div className="grid gap-x-10 gap-y-6 border-t border-edge-soft pt-8 sm:grid-cols-3">
        <Point title={t("What everyone is watching")}>{t("Trending, in theaters, what's on every streamer.")}</Point>
        <Point title={t("Your library as it is")}>{t("Your Stremio library + addons sync in untouched.")}</Point>
        <Point title={t("Nothing is collected")}>{t("No telemetry, no servers, no bundled keys.")}</Point>
      </div>
    </div>
  );
}

function Point({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h2 className="text-heading font-bold text-ink">{title}</h2>
      <p className="text-pretty text-field leading-[1.75] text-ink-muted">{children}</p>
    </div>
  );
}
