import { HarborMark } from "@/components/icons/harbor-mark";
import { useT, t as uiText } from "@/lib/i18n";

export function MobileNotice() {
  const t = useT();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-7 bg-canvas px-8 text-center">
      <div className="flex items-center gap-3 text-ink">
        <HarborMark className="h-9 w-9" />
        <span className="font-display text-page font-semibold leading-none tracking-tight">
          {uiText("Harbor")}
        </span>
      </div>
      <div className="flex max-w-md flex-col gap-3.5">
        <h1 className="text-heading font-semibold tracking-tight text-ink">
          {t("Built for desktop resolutions")}
        </h1>
        <p className="text-field leading-relaxed text-ink-muted">
          {t(
            "This instance of Harbor is made for desktop. Our standalone iOS and Android apps are coming soon, each with a bespoke, mobile-first experience built for its native platform.",
          )}
        </p>
        <p className="text-field leading-relaxed text-ink-muted">
          {t("For now, please open this site on a desktop, or build Harbor from source.")}
        </p>
      </div>
      <a
        href="https://github.com/harborstremio/harbor"
        target="_blank"
        rel="noreferrer"
        className="btn"
      >
        {t("Build from source")}
      </a>
    </div>
  );
}
