import { BookOpen, Check, Copy, Download, Loader2, Power, Radio, ShieldCheck, Wifi, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import cloudflareLogo from "@/assets/cloudflare.webp";
import pubRelayPicture from "@/assets/pubrelay.webp";
import { deleteRelay } from "@/lib/together/cf-deploy";
import { HARBOR_PUBLIC_RELAY, isPublicRelay } from "@/lib/together/relay-version";
import { useSettings } from "@/lib/settings";
import { useT } from "@/lib/i18n";
import { downloadText } from "@/lib/download-text";
import { useRelayHealth } from "./relay-panel/use-relay-health";
import { errorText } from "@/lib/i18n/errors";

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

function isCloudflareRelay(url: string): boolean {
  return /workers\.dev|cloudflare/i.test(url);
}


export function TogetherRelayPanel({
  onOpenDocs,
  onOpenDeploy,
}: {
  onOpenDocs: () => void;
  onOpenDeploy: () => void;
}) {
  const { settings, update } = useSettings();
  const t = useT();
  const [stopping, setStopping] = useState(false);
  const [stopError, setStopError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const { testing, testResult, runTest, passive } = useRelayHealth(settings.togetherRelayUrl);
  const [draftUrl, setDraftUrl] = useState("");
  const setShowDocs = (_: boolean) => onOpenDocs();
  const setShowDeploy = (_: boolean) => onOpenDeploy();

  const hasUrl = !!settings.togetherRelayUrl;
  const isCfRelay = isCloudflareRelay(settings.togetherRelayUrl);
  const isPubRelay = hasUrl && isPublicRelay(settings.togetherRelayUrl);

  const commitDraftUrl = () => {
    const v = draftUrl.trim();
    if (v) update({ togetherRelayUrl: v });
  };
  const isManaged = settings.togetherCfDeployed && !!settings.togetherCfToken && !!settings.togetherCfAccountId;

  const copy = async () => {
    if (!settings.togetherRelayUrl) return;
    await navigator.clipboard.writeText(settings.togetherRelayUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const exportBackup = async () => {
    const payload = {
      harbor: "relay-credentials",
      version: 1,
      exportedAt: new Date().toISOString(),
      relayUrl: settings.togetherRelayUrl,
      cloudflare: {
        accountId: settings.togetherCfAccountId,
        apiToken: settings.togetherCfToken,
      },
      notes: [
        "Keep this file safe and offline. Cloudflare shows API tokens only once at creation. Without this token, Harbor cannot stop, redeploy, or update this relay through its UI.",
        "To restore: open Settings -> Harbor Relay, paste the relayUrl, and re-enter the API token if you plan to manage from Harbor.",
        "You can always delete the underlying Worker manually at dash.cloudflare.com -> Workers & Pages, even without this file.",
      ],
    };
    await downloadText(
      `harbor-relay-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      ["json"],
      "Harbor relay backup",
    );
  };

  const stop = async () => {
    if (!isManaged) return;
    setStopError(null);
    setStopping(true);
    try {
      await deleteRelay(settings.togetherCfToken, settings.togetherCfAccountId);
      update({
        togetherRelayUrl: "",
        togetherCfDeployed: false,
      });
    } catch (e) {
      setStopError(e instanceof Error ? e.message : String(e));
    } finally {
      setStopping(false);
    }
  };

  return (
    <>
      {hasUrl ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-3 rounded-xl border border-edge bg-canvas/60 p-4">
            {isPubRelay ? (
              <img
                src={pubRelayPicture}
                alt={t("Harbor public relay")}
                className="h-14 w-14 shrink-0 object-contain"
                draggable={false}
              />
            ) : (
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ring-1 ${
                  isCfRelay ? "bg-[#f6821f]/15 ring-[#f6821f]/30" : "bg-accent/15 ring-accent/30"
                }`}
              >
                {isCfRelay ? (
                  <img src={cloudflareLogo} alt="Cloudflare" className="h-5 w-5 object-contain" draggable={false} />
                ) : (
                  <Radio size={18} strokeWidth={1.9} className="text-accent" />
                )}
              </span>
            )}
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-label text-ink-muted">
                {isManaged ? t("Your relay is live") : t("Connected to relay")}
              </span>
              <span dir="ltr" className="break-all text-end font-mono text-body text-ink">{settings.togetherRelayUrl}</span>
            </div>
            <button
              onClick={copy}
              className="btn btn-sm"
            >
              {copied ? <Check size={14} strokeWidth={2.2} /> : <Copy size={14} strokeWidth={1.8} />}
              {copied ? t("Copied") : t("Copy")}
            </button>
          </div>

          <div className="flex flex-col gap-1 rounded-xl bg-surface p-1">
            <div className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5">
              <div className="flex flex-col">
                <span className="text-label font-medium text-ink">{t("Watch Together")}</span>
                <span className="text-body text-ink-muted">
                  {t("Synchronizes playback state between participants in the same room.")}
                </span>
              </div>
              <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-caption font-medium text-accent">
                {t("Active")}
              </span>
            </div>
            <div className="h-px bg-edge-soft/60" />
            <div className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5">
              <div className="flex min-w-0 flex-col">
                <span className="text-label font-medium text-ink">{t("Test connection")}</span>
                <span className="text-body text-ink-muted">
                  {t("Pings your Worker at /health to confirm it's reachable from this device.")}
                </span>
              </div>
              <button
                onClick={runTest}
                disabled={testing}
                className="btn btn-sm shrink-0"
              >
                {testing ? <Loader2 size={13} strokeWidth={1.9} className="animate-spin" /> : <Wifi size={13} strokeWidth={1.9} />}
                {testing ? t("Testing…") : t("Run test")}
              </button>
            </div>
            {passive && (
              <>
                <div className="h-px bg-edge-soft/60" />
                <div className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                        passive.needsUpdate ? "bg-amber-400/15 text-amber-300" : "bg-accent/15 text-accent"
                      }`}
                    >
                      <ShieldCheck size={13} strokeWidth={2} />
                    </span>
                    <div className="flex min-w-0 flex-col">
                      <span className="text-label font-medium text-ink">
                        {passive.needsUpdate
                          ? t("Relay version {version}. Update available.", { version: passive.version ?? t("unknown") })
                          : t("Relay is current (v{version}).", { version: passive.version ?? "" })}
                      </span>
                      <span className="text-body text-ink-muted">
                        {passive.needsUpdate
                          ? isPubRelay
                            ? t("Harbor's public relay updates automatically; nothing to do.")
                            : t("Redeploy to pick up the latest Watch Together fixes. The in-app banner clears once the new version is live.")
                          : t("Running the latest Watch Together protocol.")}
                      </span>
                    </div>
                  </div>
                  {passive.needsUpdate && !isPubRelay && (
                    <button
                      onClick={() => (isManaged ? setShowDeploy(true) : setShowDocs(true))}
                      className="btn btn-sm shrink-0"
                    >
                      {isManaged ? <Power size={13} strokeWidth={2} /> : <BookOpen size={13} strokeWidth={1.9} />}
                      {isManaged ? t("Redeploy") : t("Redeploy instructions")}
                    </button>
                  )}
                </div>
              </>
            )}
            {isManaged && (
              <>
                <div className="h-px bg-edge-soft/60" />
                <div className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5">
                  <div className="flex min-w-0 flex-col">
                    <span className="text-label font-medium text-ink">{t("Backup credentials")}</span>
                    <span className="text-body text-ink-muted">
                      {t("Cloudflare shows API tokens only once. Save a copy now or you'll lose the ability to stop or redeploy this relay from Harbor.")}
                    </span>
                  </div>
                  <button
                    onClick={exportBackup}
                    className="btn btn-sm shrink-0"
                  >
                    <Download size={13} strokeWidth={1.9} />
                    {t("Export")}
                  </button>
                </div>
              </>
            )}
          </div>

          {testResult && (
            <div
              className={`flex flex-col gap-2 rounded-xl border px-3.5 py-3 ${
                testResult.ok
                  ? "border-accent/40 bg-accent/10"
                  : "border-danger/40 bg-danger/10"
              }`}
            >
              <div className="flex items-start gap-2.5">
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                    testResult.ok ? "bg-accent/25 text-accent" : "bg-danger/25 text-danger"
                  }`}
                >
                  {testResult.ok ? <Check size={12} strokeWidth={2.4} /> : <X size={12} strokeWidth={2.4} />}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className={`text-label font-medium ${testResult.ok ? "text-ink" : "text-danger"}`}>
                    {testResult.ok ? t("Relay verified end-to-end") : t("Relay test failed")}
                  </span>
                  <span className="text-body text-ink-muted">{errorText(testResult.message)}</span>
                </div>
              </div>
              {testResult.needsUpdate && !isPubRelay && (
                <button
                  onClick={() => (isManaged ? setShowDeploy(true) : setShowDocs(true))}
                  className="btn btn-primary ms-7"
                >
                  <Power size={12} strokeWidth={2} />
                  {isManaged ? t("Redeploy relay") : t("Redeploy instructions")}
                </button>
              )}
            </div>
          )}

          {isManaged ? (
            <div className="flex items-center gap-2">
              <button
                onClick={stop}
                disabled={stopping}
                className="btn flex-1 text-danger hover:bg-danger/10"
              >
                {stopping ? <Loader2 size={14} strokeWidth={1.9} className="animate-spin" /> : <Power size={14} strokeWidth={1.9} />}
                {stopping ? t("Stopping…") : t("Stop relay")}
              </button>
              <button
                onClick={() => update({ togetherRelayUrl: "" })}
                className="btn"
              >
                {t("Forget URL")}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={() => update({ togetherRelayUrl: "" })}
                className="btn flex-1"
              >
                {t("Use a different URL")}
              </button>
              <button
                onClick={() => setShowDeploy(true)}
                className="btn btn-primary flex-1"
              >
                {t("Deploy mine instead")}
              </button>
            </div>
          )}

          {stopError && (
            <p className="rounded-lg bg-danger/15 px-3 py-2 text-body text-danger">{stopError}</p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Choice
            title={isTauri ? t("Deploy a relay") : t("Deploy a relay (desktop only)")}
            sub={
              isTauri
                ? t("A relay carries play, pause and seek between everyone in the room. Yours runs free on your own Cloudflare account.")
                : t("Relay deployment requires the Cloudflare API, which is unavailable to browser clients. Use the desktop build to deploy a Worker, then enter the resulting URL below.")
            }
          >
            {isTauri && (
              <button onClick={() => setShowDeploy(true)} className="btn btn-primary">
                <Power size={16} />
                {t("Deploy")}
              </button>
            )}
          </Choice>
          <Choice
            title={t("Enter an existing relay URL:")}
            sub={t("Only enter URLs for relays you operate or trust. A relay only carries Watch Together sync messages (play, pause, seek). Nothing else passes through it.")}
            below
          >
            <input
              type="text"
              dir="ltr"
              value={draftUrl}
              onChange={(e) => setDraftUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitDraftUrl();
              }}
              onBlur={commitDraftUrl}
              placeholder="wss://your-relay.workers.dev"
              className="field min-w-0 flex-1"
            />
            <button onClick={commitDraftUrl} disabled={!draftUrl.trim()} className="btn btn-primary">
              {t("Save")}
            </button>
          </Choice>
          <Choice
            title={t("Harbor public relay")}
            sub={t("Hit your daily quota? Use Harbor's public relay, or host your own.")}
          >
            <button onClick={() => update({ togetherRelayUrl: HARBOR_PUBLIC_RELAY })} className="btn">
              <Radio size={16} />
              {t("Use Harbor's public relay")}
            </button>
          </Choice>
        </div>
      )}

      <button onClick={() => setShowDocs(true)} className="btn btn-quiet -ms-5 self-start">
        <BookOpen size={16} />
        {t("Documentation: run your own relay")}
      </button>

    </>
  );
}

/** One way to get a relay: what it is, with its button beside it or its field under it. */
function Choice({ title, sub, below = false, children }: { title: string; sub?: string; below?: boolean; children?: ReactNode }) {
  return (
    <div className={`flex gap-4 rounded-xl bg-surface px-5 py-4 ${below ? "flex-col" : "items-center justify-between"}`}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-label font-medium text-ink">{title.replace(/[:：]$/, "")}</span>
        {sub && <span className="text-body text-ink-muted">{sub}</span>}
      </div>
      {children && <div className="flex shrink-0 items-center gap-3">{children}</div>}
    </div>
  );
}
