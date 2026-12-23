import { t } from "@/lib/i18n";
import { Check, GitPullRequest } from "lucide-react";
import { openUrl } from "@/lib/window";

export function SuccessCard({
  id,
  onAnother,
}: {
  id: string;
  onAnother: () => void;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-xl bg-surface p-8">
      <div className="flex items-start gap-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
          <Check size={18} strokeWidth={2.4} />
        </span>
        <div className="flex flex-col gap-1.5">
          <h2 className="text-heading font-semibold text-ink">{t("Report received")}</h2>
          <p className="text-body text-ink-muted">
            {t("Tracked as")} <span className="font-mono text-body text-ink">{id}</span>{t(". If you left a GitHub username, you'll be tagged in the release notes when this lands.")}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={onAnother}
          className="btn btn-sm btn-primary"
        >
          {t("File another")}
        </button>
        <button
          type="button"
          onClick={() => openUrl("https://github.com/harborstremio/harbor/pulls")}
          className="btn btn-sm"
        >
          <GitPullRequest size={13} strokeWidth={1.9} />
          {t("Pitch a fix as a PR")}
        </button>
      </div>
    </section>
  );
}
