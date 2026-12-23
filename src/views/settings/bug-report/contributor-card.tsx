import { t } from "@/lib/i18n";
import { GitPullRequest, Github } from "lucide-react";
import { openUrl } from "@/lib/window";

const REPO = "https://github.com/harborstremio/harbor";

export function ContributorCard() {
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-surface p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-elevated text-ink">
          <GitPullRequest size={15} strokeWidth={1.9} />
        </span>
        <div className="flex flex-col gap-1">
          <h3 className="text-label font-semibold text-ink">{t("Want to fix it yourself?")}</h3>
          <p className="text-body text-ink-muted">
            {t("Harbor is open source. PRs that reference a bug get reviewed within 48h and ship with credit in the release notes.")}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => openUrl(REPO)}
          className="btn btn-sm"
        >
          <Github size={13} strokeWidth={1.9} />
          {t("Open repo on GitHub")}
        </button>
        <button
          type="button"
          onClick={() => openUrl(`${REPO}/pulls`)}
          className="btn btn-sm"
        >
          <GitPullRequest size={13} strokeWidth={1.9} />
          {t("Browse pull requests")}
        </button>
      </div>
    </div>
  );
}
