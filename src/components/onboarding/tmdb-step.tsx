import { Check, ExternalLink, Key, Loader2, X } from "lucide-react";
import { useState } from "react";
import tmdbLogo from "@/assets/addon-logos/tmdb.png";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { openUrl } from "@/lib/window";
import { StepHeading } from "./step-heading";

export function TmdbStep() {
  const { settings, update } = useSettings();
  const t = useT();
  const [draft, setDraft] = useState(settings.tmdbKey);
  const [status, setStatus] = useState<"idle" | "checking" | "ok" | "bad">(
    settings.tmdbKey ? "ok" : "idle",
  );
  const [pulseKey, setPulseKey] = useState(0);

  const validate = async () => {
    if (!draft.trim()) return;
    setStatus("checking");
    try {
      const res = await fetch(
        `https://api.themoviedb.org/3/configuration?api_key=${encodeURIComponent(draft.trim())}`,
      );
      if (res.ok) {
        await new Promise((r) => setTimeout(r, 460));
        update({ tmdbKey: draft.trim() });
        setStatus("ok");
        setPulseKey((k) => k + 1);
      } else {
        setStatus("bad");
      }
    } catch {
      setStatus("bad");
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <StepHeading about={t("Metadata")} title={`${t("Connect")} TMDB`}
        mark={<img src={tmdbLogo} alt="" className="h-[0.8em] w-[0.8em] rounded-md" />}
      >
        {t(
          "Free, two-minute signup. Unlocks Trending, In Theaters Now, Top Rated, and per-streaming catalogs (Netflix, Disney+, Hulu, …). Your key stays on this machine.",
        )}
      </StepHeading>
      <button
        onClick={() => openUrl("https://www.themoviedb.org/settings/api")}
        className="btn w-fit"
      >
        {t("Get a free key at themoviedb.org")} <ExternalLink size={16} />
      </button>
      <div className="flex items-center gap-2.5">
        <div
          key={`pulse-${pulseKey}`}
          className={`field flex flex-1 items-center gap-3 ${
            status === "ok" ? "animate-verified-pulse" : ""
          }`}
        >
          <Key size={16} className="shrink-0 text-ink-subtle" />
          <input
            type="password"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setStatus("idle");
              update({ tmdbKey: e.target.value.trim() });
            }}
            onKeyDown={(e) => e.key === "Enter" && validate()}
            placeholder={t("v3 API key")}
            spellCheck={false}
            autoComplete="off"
            className="field-bare"
          />
          {status === "ok" && (
            <Check
              key={`check-${pulseKey}`}
              size={16}
              strokeWidth={2.5}
              className="animate-done-pop text-accent"
            />
          )}
          {status === "bad" && <X size={16} strokeWidth={2.5} className="animate-done-pop text-danger" />}
        </div>
        <button
          onClick={validate}
          disabled={!draft.trim() || status === "checking" || status === "ok"}
          className={`btn h-(--height-field) min-w-[128px] ${
            status === "ok" ? "animate-verified-button-pulse bg-accent-soft! text-accent! opacity-100!" : "btn-primary"
          }`}
        >
          {status === "checking" ? (
            <span className="flex items-center gap-2 animate-copy-swap">
              <Loader2 size={14} className="animate-spin" />
              {t("Checking")}
            </span>
          ) : status === "ok" ? (
            <span key={`saved-${pulseKey}`} className="flex items-center gap-1.5 whitespace-nowrap animate-copy-swap">
              <Check size={14} strokeWidth={2.8} />
              {t("Saved")}
            </span>
          ) : (
            t("Verify")
          )}
        </button>
      </div>
      <p className="text-label text-ink-muted">
        {t("Skip if you'd rather just use Cinemeta. Harbor still works, you'll just see fewer rails.")}
      </p>
    </div>
  );
}
