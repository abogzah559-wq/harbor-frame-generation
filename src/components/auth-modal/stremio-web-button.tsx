import { ExternalLink, Loader2 } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { useT } from "@/lib/i18n";
import { canStremioWebAuth, startStremioWebAuth } from "@/lib/stremio-auth";
import { errorText } from "@/lib/i18n/errors";

export function StremioWebButton({ onDone, disabled }: { onDone: () => void; disabled?: boolean }) {
  const { signInWithKey } = useAuth();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!canStremioWebAuth()) return null;

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const key = await startStremioWebAuth();
      await signInWithKey(key);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed.");
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={start}
        disabled={busy || disabled}
        className="btn btn-primary"
      >
        {busy ? (
          <>
            <Loader2 size={15} className="animate-spin" />
            {t("Continue in your browser...")}
          </>
        ) : (
          <>
            {t("Sign in with Stremio")}
            <ExternalLink size={14} />
          </>
        )}
      </button>
      <p className="text-center text-caption leading-snug text-ink-subtle">
        {t("Opens Stremio in your browser. Works with email, Facebook, and Apple accounts.")}
      </p>
      {error && <p className="rounded-lg bg-danger/15 px-3 py-2 text-body text-danger">{errorText(error)}</p>}
    </div>
  );
}
