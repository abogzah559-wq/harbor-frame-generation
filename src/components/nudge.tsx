import { ArrowRight, X } from "lucide-react";
import tmdbLogo from "@/assets/addon-logos/tmdb.png";
import { useT } from "@/lib/i18n";
import { useOnboarding } from "@/lib/onboarding";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";

const KEY = "tmdb-nudge";

export function TmdbNudge({ suppress }: { suppress?: boolean } = {}) {
  const { settings } = useSettings();
  const { isDismissed, dismiss } = useOnboarding();
  const { openSettings } = useView();
  const t = useT();

  if (settings.tmdbKey || isDismissed(KEY) || suppress) return null;

  return (
    <div className="group animate-nudge-in flex items-center gap-4 rounded-xl border border-edge-soft bg-elevated/95 px-5 py-4 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.6)]">
      <img
        src={tmdbLogo}
        alt="TMDB"
        className="h-10 w-10 shrink-0 rounded-full object-cover"
        draggable={false}
      />
      <div className="min-w-0 flex-1">
        <p className="text-label font-medium text-ink">{t("Add your free TMDB key for Arabic titles and search")}</p>
        <p className="text-body text-ink-subtle">
          {t("With your own key, titles and stories show in Arabic and you can search in Arabic. It takes a minute.")}
        </p>
      </div>
      <button
        onClick={() => openSettings("library")}
        className="btn btn-sm btn-primary"
      >
        {t("Set up")}
        <ArrowRight size={13} strokeWidth={2.6} className="dir-icon" />
      </button>
      <button
        onClick={() => dismiss(KEY)}
        aria-label={t("Dismiss")}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-subtle transition-colors hover:bg-raised hover:text-ink"
      >
        <X size={15} />
      </button>
    </div>
  );
}
