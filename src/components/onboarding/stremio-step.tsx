import { Check, ChevronLeft, ExternalLink, Loader2, User } from "lucide-react";
import { useState } from "react";
import stremioLogo from "@/assets/stremio-wordmark.png";
import { useAuth } from "@/lib/auth";
import { StepHeading } from "./step-heading";
import { useT } from "@/lib/i18n";
import { openUrl } from "@/lib/window";
import { errorText } from "@/lib/i18n/errors";
import { FitText } from "@/components/fit-text";

export function StremioStep() {
  const { user, signIn } = useAuth();
  const t = useT();
  const [mode, setMode] = useState<"intro" | "form">("intro");
  const [direction, setDirection] = useState<"forward" | "back" | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const goToForm = () => {
    setDirection("forward");
    setMode("form");
  };

  const goToIntro = () => {
    setDirection("back");
    setMode("intro");
    setError(null);
  };

  const animClass =
    direction === "forward"
      ? "animate-slide-from-right"
      : direction === "back"
        ? "animate-slide-from-left"
        : "";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Sign-in failed"));
    } finally {
      setBusy(false);
    }
  };

  if (user) {
    return (
      <div className="flex flex-col gap-8">
        <StepHeading about="Stremio" title={t("You're in")}>
          {t("Library and addons will sync in once you're past setup.")}
        </StepHeading>
        <div className="flex items-center gap-4 rounded-xl border border-edge-soft bg-elevated px-5 py-4">
          <StremioAvatar
            src={user.avatar}
            initial={(user.fullname || user.email).trim()[0]?.toUpperCase()}
          />
          <div className="min-w-0 flex-1">
            <FitText as="div" className="text-field font-medium text-ink">
              {user.fullname || user.email.split("@")[0] || t("Your account")}
            </FitText>
            {user.email && <div className="truncate text-label text-ink-muted">{user.email}</div>}
          </div>
          <Check size={20} className="text-accent" />
        </div>
      </div>
    );
  }

  if (mode === "form") {
    return (
      <form key="form" onSubmit={submit} className={`mx-auto flex max-w-[460px] flex-col gap-5 ${animClass}`}>
        <button
          type="button"
          onClick={goToIntro}
          className="btn btn-sm btn-quiet w-fit -ms-4"
        >
          <ChevronLeft size={16} className="dir-icon" />
          {t("Back")}
        </button>
        <div className="flex justify-center">
          <img
            src={stremioLogo}
            alt="Stremio"
            className="h-12"
            style={{ filter: "grayscale(1) invert(1)" }}
          />
        </div>
        <div className="flex flex-col gap-3">
          <FormField
            label={t("Email")}
            type="email"
            value={email}
            onChange={setEmail}
            autoFocus
            disabled={busy}
          />
          <FormField
            label={t("Password")}
            type="password"
            value={password}
            onChange={setPassword}
            disabled={busy}
          />
        </div>
        {error && (
          <p className="rounded-lg bg-danger/15 px-3 py-2 text-label text-danger">{errorText(error)}</p>
        )}
        <button
          type="submit"
          disabled={busy || !email || !password}
          className="btn btn-lg btn-primary"
        >
          {busy ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              {t("Signing in…")}
            </>
          ) : (
            t("Sign in to Stremio")
          )}
        </button>
        <button
          type="button"
          onClick={() => openUrl("https://www.stremio.com/register")}
          className="flex items-center justify-center gap-1.5 text-label text-ink-muted transition-colors hover:text-ink"
        >
          <span>{t("Don't have an account?")}</span>
          <span className="font-medium text-ink">{t("Create one")}</span>
          <ExternalLink size={14} />
        </button>
      </form>
    );
  }

  return (
    <div key="intro" className={`flex flex-col gap-8 ${animClass}`}>
      <StepHeading about="Stremio" title={t("Bring in your library")}>
        {t(
          "Sign in to mirror your Continue Watching, watchlist, and any addons you've already curated. Optional; Harbor works fully signed-out.",
        )}
      </StepHeading>
      <div className="flex flex-col items-start gap-4">
        <button
          onClick={goToForm}
          className="btn btn-lg"
        >
          {t("Sign in with")}
          <img
            src={stremioLogo}
            alt="Stremio"
            className="h-7"
            style={{ filter: "grayscale(1) invert(1)" }}
          />
        </button>
        <button
          onClick={() => openUrl("https://www.stremio.com/register")}
          className="text-label text-ink-muted transition-colors hover:text-ink"
        >
          {t("Don't have an account? Create one →")}
        </button>
      </div>
    </div>
  );
}

function FormField({
  label,
  type,
  value,
  onChange,
  autoFocus,
  disabled,
}: {
  label: string;
  type: string;
  value: string;
  onChange: (v: string) => void;
  autoFocus?: boolean;
  disabled?: boolean;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-label font-medium text-ink-muted">
        {label}
      </span>
      <input
        type={type}
        value={value}
        autoFocus={autoFocus}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        autoComplete={type === "password" ? "current-password" : "email"}
        className="field disabled:opacity-50"
      />
    </label>
  );
}

function StremioAvatar({ src, initial }: { src?: string; initial?: string }) {
  const [failed, setFailed] = useState(false);
  const url = !failed ? src || "https://web.stremio.com/images/default_avatar.png" : null;
  if (url) {
    return (
      <img
        src={url}
        alt=""
        onError={() => setFailed(true)}
        className="h-10 w-10 rounded-full bg-canvas object-cover"
      />
    );
  }
  return (
    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-field font-medium text-canvas">
      {initial ?? <User size={20} />}
    </div>
  );
}
