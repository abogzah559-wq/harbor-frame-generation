import { Check, Download, Github, Link2, Loader2, Lock, RotateCw, Wrench } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import cornerSvg from "@/assets/corner.svg";
import harborDiscord from "@/assets/harbor-discord.svg";
import { useAuth } from "@/lib/auth";
import { useOnboarding } from "@/lib/onboarding";
import {
  resetOmdbBudget,
  subscribeOmdbBudget,
  type OmdbBudget,
  omdbBudget as readOmdbBudget,
} from "@/lib/providers/omdb";
import { useSettings } from "@/lib/settings";
import { repairStremioLibrary, type RepairProgress, type RepairResult } from "@/lib/stremio-library-repair";
import { findCorruptAnimeEntries, healCorruptAnimeEntries } from "@/lib/anime-cw-repair";
import { clearResurfaceCache } from "@/lib/cw-resurface";
import type { LibraryItem } from "@/lib/stremio";
import { openUrl } from "@/lib/window";
import {
  HARBOR_BUILD,
  RELEASES_URL,
  checkSelfUpdate,
  installSelfUpdateNow,
  useSelfUpdate,
} from "@/lib/selfupdate";
import { BackupRow } from "./backup-row";
import { SettingsRecoverRow } from "./settings-recover-row";
import { PrivacyRow } from "./privacy-row";
import { TrayRow } from "./tray-row";
import { RowIcon, Section, ToggleRow } from "./shared";
import { Signature } from "./signature";
import { CustomCodeCard, DownloadsSection } from "./player-panel";
import { DesktopOnlyBlock } from "./player-panel/internals";
import { useT, t, t as uiText } from "@/lib/i18n";
import { errorText } from "@/lib/i18n/errors";
import { Interpolate } from "@/components/interpolate";

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
const DOWNLOAD_URL = "https://harbor.site/download";
const SOURCE_URL = "https://github.com/harborstremio/harbor";

export function AdvancedPanel() {
  const t = useT();
  return (
    <>
      {!isTauri && <WebBuildBanner />}

      {isTauri && (
        <Section
          title={t("Updates")}
          subtitle={t("Harbor checks for a new version when it starts and every 30 minutes, downloads it in the background and installs it when you restart Harbor.")}
        >
          <UpdatesRow />
        </Section>
      )}

      <Section
        title={t("Backup & restore")}
        subtitle={t("Export your entire Harbor setup to a single file, then restore it on a new computer or keep it as a backup. Everything is included except your Stremio sign-in.")}
      >
        <SettingsRecoverRow />
        <BackupRow />
      </Section>

      <Section
        title={t("Downloads")}
        subtitle={t("Where Harbor saves videos when you hit Download in the player. Pick any folder, including one on a different drive.")}
      >
        <DownloadsSection />
      </Section>

      <Section
        title={t("Privacy")}
        subtitle={t("Harbor sends no telemetry. This also drops outbound ad, analytics, and tracker requests that addons or metadata providers try to make, before they leave your machine.")}
      >
        <PrivacyRow />
      </Section>

      {isTauri && (
        <Section
          title={t("System tray")}
          subtitle={t("Keep Harbor a click away. Close it to the system tray instead of quitting, and control it from the tray menu. These also mirror into the tray menu live.")}
        >
          <TrayRow />
        </Section>
      )}

      {isTauri && (
        <Section
          title={t("Stremio install links")}
          subtitle={t("Harbor catches stremio:// install links so the configure-and-install flow stays inside the app. Every install also syncs to your Stremio account, so the official app remains the canonical home for your library.")}
        >
          <StremioDeeplinkRow />
        </Section>
      )}

      {isTauri && (
        <Section
          title={t("Discord Rich Presence")}
          subtitle={t("Let your Discord friends see what you are watching, with the show poster and a live progress bar. Desktop only, and only your own Discord client is involved (nothing touches a Harbor server).")}
        >
          <DiscordPresenceRow />
        </Section>
      )}

      <Section
        title={t("API budget")}
        subtitle={t("Daily call counter for OMDb rating lookups. Reset if it stops returning fresh scores.")}
      >
        <OmdbBudgetRow />
      </Section>

      <Section
        title={t("Onboarding")}
        subtitle={t("Replay the walkthrough or unhide every dismissed tip in the app.")}
      >
        <OnboardingRow />
      </Section>

      <Section
        title={t("Stremio library repair")}
        subtitle={t("Scans your Stremio library and rewrites any item whose shape doesn't match Stremio's exact schema. Safe to run anytime; only items that need fixing get touched.")}
      >
        <DesktopOnlyBlock>
          <LibraryRepairRow />
          <AnimeRepairRow />
        </DesktopOnlyBlock>
      </Section>

      <CustomCodeCard />

      <Section
        title={t("About")}
        subtitle={t("Build identity. Useful when reporting a problem.")}
      >
        <AboutRow />
      </Section>

      <LegalDisclaimer />

      <Signature />
    </>
  );
}

function LegalDisclaimer() {
  return (
    <section className="rounded-2xl border border-edge-soft bg-canvas/30 p-5">
      <span className="block text-label font-bold text-ink-muted">
        {uiText("Legal")}
      </span>
      <p className="mt-2 text-body text-ink-muted">
        <Interpolate
          text={t("Harbor is an independent, open-source desktop and web client. It is {no}, the maker of {stremio}, or with any company, addon author, or trademark holder referenced inside the app. Stremio, Cinemeta, OpenSubtitles, Real-Debrid, Premiumize, AllDebrid, TorBox, DebridLink, TMDB, Trakt, IMDb, Netflix, Disney+, and all other names, logos, and brand references are property of their respective owners and are used here only for compatibility and identification.")}
          values={{
            no: <span className="font-semibold text-ink">{t("not affiliated with, endorsed by, sponsored by, or in any way associated with Stremio Ltd.")}</span>,
            stremio: <span className="font-semibold text-ink">Stremio</span>,
          }}
        />
      </p>
      <p className="mt-2 text-body text-ink-muted">
        {uiText("Harbor itself does not host, distribute, or index any media. All streams come from third-party addons, debrid services, or your own Stremio account that you configure yourself. You are responsible for what you choose to play and for complying with the laws of your jurisdiction.")}
      </p>
    </section>
  );
}

function WebBuildBanner() {
  const t = useT();
  return (
    <section className="relative overflow-hidden rounded-2xl border border-edge bg-elevated/60 p-7">
      <div className="group absolute -end-6 bottom-0 aspect-square h-[82%] cursor-default">
        <img
          src={cornerSvg}
          alt=""
          aria-hidden
          draggable={false}
          className="h-full w-full select-none transition-[filter] duration-[280ms] ease-out will-change-[filter] group-hover:blur-[7px] group-hover:brightness-[0.55]"
        />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex h-14 w-14 scale-90 items-center justify-center rounded-full border border-white/20 bg-canvas/40 text-ink opacity-0 backdrop-blur-md transition-[opacity,transform] duration-[280ms] ease-out group-hover:scale-100 group-hover:opacity-100">
            <Lock size={22} strokeWidth={2.1} />
          </span>
        </div>
      </div>
      <div className="relative z-10 flex max-w-[54%] flex-col gap-3">
        <span className="w-fit rounded-full border border-edge-soft bg-canvas/60 px-2.5 py-0.5 text-caption font-semibold text-ink-muted">
          {t("Web build")}
        </span>
        <h2 className="text-heading font-medium text-ink">
          {t("Where your data lives")}
        </h2>
        <p className="text-body text-ink-muted">
          {t("Everything you save here stays in this browser. Your Stremio login, API keys, watch progress, picker cache, dismissed tips. Harbor servers never see any of it. Clearing your browser data wipes it.")}
        </p>
        <p className="text-body text-ink-muted">
          {t("The web build can't run mpv, the trickplay generator, the local bandwidth probe, or your own Cloudflare relay. If you want HDR passthrough, TrueHD or DTS-HD audio, and smoother seeking, grab the desktop app.")}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openUrl(DOWNLOAD_URL)}
            className="flex h-10 w-fit items-center gap-2 rounded-xl bg-ink px-4 text-body font-semibold text-canvas transition-transform hover:scale-[1.02] active:scale-[0.97]"
          >
            <Download size={14} strokeWidth={2.4} />
            {t("Get Harbor for desktop")}
          </button>
          <button
            type="button"
            onClick={() => openUrl(SOURCE_URL)}
            className="flex h-10 w-fit items-center gap-2 rounded-xl border border-edge bg-elevated/60 px-4 text-body font-semibold text-ink transition-colors hover:border-ink hover:bg-elevated"
          >
            <Github size={14} strokeWidth={2.2} />
            {t("Source code")}
          </button>
        </div>
      </div>
    </section>
  );
}

function StremioDeeplinkRow() {
  const t = useT();
  const { settings, update } = useSettings();
  const on = settings.stremioDeeplinkInstall;
  return (
    <div className="flex flex-col gap-2.5">
      <ToggleRow
        label={t("Catch stremio:// install links inside Harbor")}
        sub={t("Harbor's in-app installer animates the manifest install and keeps you in context. Anything Harbor installs is also synced to your Stremio account, so the official app stays the canonical library. Turn this off and Stremio becomes the only handler for stremio:// links; Harbor still installs anything you trigger from inside the app (Configure & install, paste, drag-and-drop).")}
        leading={
          <RowIcon on={on}>
            <Link2 size={18} strokeWidth={2.2} />
          </RowIcon>
        }
        value={on}
        onChange={(v) => update({ stremioDeeplinkInstall: v })}
      />
      {on ? (
        <p className="px-1 text-body text-ink-muted">
          {t("Heads up: if Stremio is also installed, Windows may ask which app to use the first time a stremio:// link fires. Pick Harbor to make it stick.")}
        </p>
      ) : (
        <p className="px-1 text-body text-ink-muted">
          {t("stremio:// links now open in the Stremio app. Harbor will only install when you trigger it from inside Harbor.")}
        </p>
      )}
    </div>
  );
}

function UpdatesRow() {
  const t = useT();
  const u = useSelfUpdate();
  const ready = u.status === "ready";
  const busy = u.status === "checking" || u.status === "downloading";
  const status =
    u.status === "checking"
      ? t("Checking for a newer version.")
      : u.status === "downloading"
        ? t("Downloading {tag}: {pct}%", { tag: u.tag ?? "", pct: Math.round(u.progress * 100) })
        : ready
          ? t("Downloaded. Restart Harbor to install it.")
          : u.status === "uptodate"
            ? t("You're on the latest version.")
            : u.status === "error"
              ? t("Couldn't reach the update server. Try again in a moment.")
              : t("Harbor checks automatically every 30 minutes.");
  return (
    <div className="flex items-center gap-3 rounded-xl border border-edge-soft bg-canvas/40 px-4 py-3.5">
      <div
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
          ready ? "bg-accent/15 text-accent" : "bg-raised text-ink-muted"
        }`}
      >
        <RotateCw size={18} strokeWidth={2} className={busy ? "animate-spin" : ""} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-label font-medium text-ink">
          {ready && u.tag ? t("{tag} available", { tag: u.tag }) : `boost-${HARBOR_BUILD}`}
        </span>
        <span className="text-body text-ink-muted">{status}</span>
      </div>
      <button
        onClick={() => openUrl(RELEASES_URL)}
        className="flex h-10 shrink-0 items-center rounded-lg px-3 text-body font-medium text-ink-muted transition-colors hover:bg-raised hover:text-ink"
      >
        {t("Release notes")}
      </button>
      {ready ? (
        <button
          onClick={installSelfUpdateNow}
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-accent px-4 text-body font-semibold text-[#1b1304] transition-[filter] hover:brightness-105"
        >
          <Download size={15} strokeWidth={2.2} /> {t("Restart now")}
        </button>
      ) : (
        <button
          onClick={() => void checkSelfUpdate()}
          disabled={busy}
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-edge px-3.5 text-body font-medium text-ink transition-colors hover:bg-raised disabled:opacity-60"
        >
          {busy ? <Loader2 size={15} className="animate-spin" /> : <RotateCw size={15} strokeWidth={2.2} />}
          {busy ? t("Checking") : t("Check for updates")}
        </button>
      )}
    </div>
  );
}

function DiscordPresenceRow() {
  const t = useT();
  const { settings, update } = useSettings();
  const on = settings.discordRichPresence;
  return (
    <div className="flex flex-col gap-2.5">
      <ToggleRow
        label={t("Show on Discord")}
        sub={t("Display what you are watching on your Discord profile, with the show poster and a live progress bar. Requires the Discord desktop app to be running.")}
        leading={
          <img src={harborDiscord} alt="" draggable={false} className="h-14 w-auto max-w-none shrink-0 object-contain" />
        }
        value={on}
        onChange={(v) => update({ discordRichPresence: v })}
      />
      {on && (
        <div className="flex flex-col gap-1.5 ps-4">
          <ToggleRow
            label={t("Hide the title")}
            sub={t("Show 'Watching something' with no show name or poster.")}
            value={settings.discordHideTitle}
            onChange={(v) => update({ discordHideTitle: v })}
          />
          <ToggleRow
            label={t("Show while paused")}
            sub={t("Keep the presence visible when playback is paused.")}
            value={settings.discordShowWhenPaused}
            onChange={(v) => update({ discordShowWhenPaused: v })}
          />
          <ToggleRow
            label={t("Show while browsing")}
            sub={t("Display 'Browsing Harbor' when nothing is playing.")}
            value={settings.discordShowWhenBrowsing}
            onChange={(v) => update({ discordShowWhenBrowsing: v })}
          />
          <ToggleRow
            label={t("Show poster")}
            sub={t("Reveal the show or movie artwork. Off keeps the title but hides the poster.")}
            value={settings.discordShowPoster}
            onChange={(v) => update({ discordShowPoster: v })}
          />
          <ToggleRow
            label={t("Show elapsed time")}
            sub={t("Display the live progress bar showing how far into the title you are.")}
            value={settings.discordShowTimestamp}
            onChange={(v) => update({ discordShowTimestamp: v })}
          />
          <ToggleRow
            label={t("Watch party join button")}
            sub={t("Add a Join button with your room link while you're in a watch party.")}
            value={settings.discordShowPartyJoin}
            onChange={(v) => update({ discordShowPartyJoin: v })}
          />
          <p className="px-1 pt-1 text-body text-ink-muted">
            {t("And for the naughty ones: browsing or rating an adult addon never shows on Discord.")}
          </p>
        </div>
      )}
    </div>
  );
}

function OmdbBudgetRow() {
  const tr = useT();
  const { settings } = useSettings();
  const [budget, setBudget] = useState<OmdbBudget>(() => readOmdbBudget());
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => subscribeOmdbBudget(setBudget), []);
  useEffect(() => {
    if (!confirmed) return;
    const t = setTimeout(() => setConfirmed(false), 1400);
    return () => clearTimeout(t);
  }, [confirmed]);

  if (!settings.omdbKey) {
    return (
      <ActionRow
        label={tr("OMDB daily budget")}
        sub={tr("Save an OMDB key in Library & metadata to enable rating fetches.")}
        disabled
      />
    );
  }

  const sub = budget.keyInvalid
    ? tr("Key rejected. Check it on Library & metadata.")
    : tr("{used} / {limit} requests today.", { used: budget.used, limit: budget.limit }) +
      (budget.exhausted ? " " + tr("Budget exhausted, resets at midnight UTC.") : "");

  return (
    <ActionRow
      label={tr("OMDB daily budget")}
      sub={sub}
      cta={confirmed ? tr("Reset") : tr("Reset counter")}
      icon={confirmed ? <Check size={14} strokeWidth={2.6} /> : <RotateCw size={14} />}
      tone={confirmed ? "success" : "neutral"}
      onClick={() => {
        resetOmdbBudget();
        setConfirmed(true);
      }}
    />
  );
}

function OnboardingRow() {
  const tr = useT();
  const { resetOnboarding, resetNudges } = useOnboarding();
  const [phase, setPhase] = useState<"idle" | "walkthrough" | "hints">("idle");
  useEffect(() => {
    if (phase === "idle") return;
    const t = setTimeout(() => setPhase("idle"), 1400);
    return () => clearTimeout(t);
  }, [phase]);

  return (
    <div className="flex flex-col gap-2.5">
      <ActionRow
        label={tr("Replay walkthrough")}
        sub={tr("Re-runs the welcome flow and clears every dismissed tip.")}
        cta={phase === "walkthrough" ? tr("Done") : tr("Replay")}
        icon={phase === "walkthrough" ? <Check size={14} strokeWidth={2.6} /> : <RotateCw size={14} />}
        tone={phase === "walkthrough" ? "success" : "neutral"}
        onClick={() => {
          resetOnboarding();
          setPhase("walkthrough");
        }}
      />
      <ActionRow
        label={tr("Restore dismissed hints")}
        sub={tr("Brings back the small in-app tips you've dismissed without redoing the welcome flow.")}
        cta={phase === "hints" ? tr("Restored") : tr("Restore")}
        icon={phase === "hints" ? <Check size={14} strokeWidth={2.6} /> : <RotateCw size={14} />}
        tone={phase === "hints" ? "success" : "neutral"}
        onClick={() => {
          resetNudges();
          setPhase("hints");
        }}
      />
    </div>
  );
}

function AboutRow() {
  const t = useT();
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-edge-soft bg-canvas/40 px-4 py-3.5 text-body text-ink-muted">
      <InfoLine label={t("Version")} value={`boost-${HARBOR_BUILD} (Harbor ${__APP_VERSION__})`} />
      <InfoLine label={t("Build")} value={isTauri ? t("Desktop (Tauri 2 / WebView2)") : t("Web")} />
      <InfoLine label={t("Maintained by")} value="3zT" />
    </div>
  );
}

function InfoLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="text-label font-semibold text-ink-muted">
        {label}
      </span>
      <span className="text-body tabular-nums text-ink">{value}</span>
    </div>
  );
}

function ActionRow({
  label,
  sub,
  cta,
  icon,
  tone = "neutral",
  onClick,
  disabled,
}: {
  label: string;
  sub: string;
  cta?: string;
  icon?: ReactNode;
  tone?: "neutral" | "success";
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-4 rounded-xl border border-edge-soft bg-canvas/40 px-4 py-3 ${
        disabled ? "opacity-60" : ""
      }`}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-label font-medium text-ink">{label}</span>
        <span className="text-body text-ink-muted">{sub}</span>
      </div>
      {cta && (
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          className={`flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-body font-semibold transition-all ${
            tone === "success"
              ? "bg-accent/15 text-accent"
              : "border border-edge bg-elevated text-ink hover:border-ink hover:scale-[1.02] active:scale-[0.97]"
          } disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100`}
        >
          {icon}
          {cta}
        </button>
      )}
    </div>
  );
}

function LibraryRepairRow() {
  const t = useT();
  const { authKey } = useAuth();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<RepairProgress | null>(null);
  const [result, setResult] = useState<RepairResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (!authKey || busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    setProgress({ phase: "fetching" });
    try {
      const r = await repairStremioLibrary(authKey, (p) => setProgress(p));
      setResult(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!authKey) {
    return (
      <ActionRow
        label={t("Repair library")}
        sub={t("Sign in to Stremio first. The repair scans only the active profile's library.")}
      />
    );
  }

  const statusLine = (() => {
    if (error) return t("Failed: {error}", { error: errorText(error) });
    if (result) {
      if (result.total === 0) return t("Library is empty. Nothing to repair.");
      return (
        t("{repaired} fixed, {clean} already clean", { repaired: result.repaired, clean: result.alreadyClean }) +
        (result.unrepairable > 0 ? t(", {n} unrepairable", { n: result.unrepairable }) : "") +
        "."
      );
    }
    if (!progress) return t("Rewrites every library item to match Stremio's exact schema. Run once if your Stremio app started crashing after Harbor synced playback.");
    if (progress.phase === "fetching") {
      return progress.total ? t("Fetching {n} items…", { n: progress.total }) : t("Fetching library index…");
    }
    if (progress.phase === "normalizing") {
      return progress.needsRepair != null
        ? t("{n} items need repair.", { n: progress.needsRepair })
        : t("Checking {n} items…", { n: progress.total ?? 0 });
    }
    if (progress.phase === "pushing") {
      return t("Pushing {pushed} of {total}…", { pushed: progress.pushed ?? 0, total: progress.needsRepair ?? 0 });
    }
    return t("Done.");
  })();

  return (
    <ActionRow
      label={t("Repair library")}
      sub={statusLine}
      cta={busy ? t("Working…") : result ? t("Run again") : t("Repair now")}
      icon={busy ? <Loader2 size={13} strokeWidth={2.4} className="animate-spin" /> : <Wrench size={13} strokeWidth={2.4} />}
      onClick={run}
      disabled={busy}
      tone={result && result.repaired > 0 && !error ? "success" : undefined}
    />
  );
}

function AnimeRepairRow() {
  const t = useT();
  const { authKey } = useAuth();
  const [phase, setPhase] = useState<"idle" | "scanning" | "scanned" | "removing" | "done" | "error">("idle");
  const [found, setFound] = useState<LibraryItem[]>([]);
  const [removed, setRemoved] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const scan = async () => {
    if (!authKey) return;
    setPhase("scanning");
    setError(null);
    try {
      const items = await findCorruptAnimeEntries(authKey);
      setFound(items);
      setPhase("scanned");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase("error");
    }
  };

  const remove = async () => {
    if (!authKey || found.length === 0) return;
    setPhase("removing");
    try {
      const n = await healCorruptAnimeEntries(authKey, found);
      clearResurfaceCache();
      setRemoved(n);
      setPhase("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase("error");
    }
  };

  if (!authKey) {
    return (
      <ActionRow
        label={t("Repair anime library")}
        sub={t("Sign in to Stremio first. This scans the active profile's library.")}
      />
    );
  }

  const names =
    found.slice(0, 4).map((i) => i.name || i._id).join(", ") + (found.length > 4 ? "…" : "");
  const showRemove = phase === "scanned" && found.length > 0;
  const busy = phase === "scanning" || phase === "removing";
  const sub = (() => {
    if (error) return t("Failed: {error}", { error: errorText(error) });
    if (phase === "scanning") return t("Scanning your library…");
    if (phase === "scanned")
      return found.length === 0
        ? t("No issues found. Your anime library looks clean.")
        : t("Found {n}: {names}. These are saved under the wrong id, which breaks Continue Watching and Trakt marking.", { n: found.length, names });
    if (phase === "removing") return t("Removing…");
    if (phase === "done") return t("Removed {n}. Rewatch and they re-add correctly.", { n: removed });
    return t("Finds anime saved under a movie or series id (which breaks Continue Watching and Trakt) and removes just those so they re-add correctly.");
  })();
  const cta = (() => {
    if (phase === "scanning") return t("Scanning…");
    if (phase === "removing") return t("Removing…");
    if (showRemove) return t("Remove {n}", { n: found.length });
    if (phase === "done" || phase === "error" || (phase === "scanned" && found.length === 0))
      return t("Scan again");
    return t("Scan for corruption");
  })();

  return (
    <ActionRow
      label={t("Fix corrupted anime")}
      sub={sub}
      cta={cta}
      icon={busy ? <Loader2 size={13} strokeWidth={2.4} className="animate-spin" /> : <Wrench size={13} strokeWidth={2.4} />}
      onClick={showRemove ? remove : scan}
      disabled={busy}
      tone={phase === "done" && removed > 0 ? "success" : undefined}
    />
  );
}

