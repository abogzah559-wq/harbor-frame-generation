import { Loader2, TriangleAlert } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useStoppedDebrids, type StoppedDebrid } from "@/lib/debrid/registry";
import { checkDebrid } from "@/lib/debrid/status";
import { DEBRID_NAME, type DebridSlug } from "@/lib/debrid/types";
import { useT } from "@/lib/i18n";
import { shortDate } from "@/lib/i18n/format";
import type { AddonNotice } from "@/lib/streams/notices";
import { useView } from "@/lib/view";
import { openUrl } from "@/lib/window";

const ACCOUNT: Record<DebridSlug, string> = {
  rd: "https://real-debrid.com/premium",
  tb: "https://torbox.app/subscription",
  ad: "https://alldebrid.com/offer/",
  pm: "https://www.premiumize.me/premium",
  dl: "https://debrid-link.com/webapp/premium",
};

type T = ReturnType<typeof useT>;

function whyStopped({ client: { name }, status }: StoppedDebrid, t: T): string {
  if (status.state === "badKey") return t("{name} no longer accepts your key.", { name });
  if (status.state === "none") return t("Your {name} account has no subscription.", { name });
  return status.until
    ? t("Your {name} subscription ended on {date}.", { name, date: shortDate(status.until * 1000) })
    : t("Your {name} subscription has ended.", { name });
}

function whatAddonSaid({ addonName: addon, reason, service }: AddonNotice, t: T): string {
  const name = service ? DEBRID_NAME[service] : "";
  if (reason === "badKey") return t("The {name} key in the addon {addon} is not accepted.", { name, addon });
  if (reason === "ended") return t("The {name} subscription in the addon {addon} has ended.", { name, addon });
  return t("The addon {addon} could not get its sources.", { addon });
}

/**
 * Why sources are missing, once, above the list: a saved service that stopped,
 * and what the addons answered in place of sources.
 */
export function PickerNotice({ notices, hidden, others, onShowHidden, onRefresh, forKid }: {
  notices: AddonNotice[];
  /** How many links of an ended subscription are left out. */
  hidden: number;
  /** There are sources all the same. */
  others: boolean;
  onShowHidden: () => void;
  onRefresh: () => void;
  /** A child sees the reason only: the settings are not theirs. */
  forKid: boolean;
}) {
  const t = useT();
  const { openSettings, setView } = useView();
  const stopped = useStoppedDebrids();
  const [asking, setAsking] = useState(false);
  // An addon that was given the same key says the same again.
  const said = notices.filter((n) => !stopped.some((d) => d.client.slug === n.service));
  const reasons = [...new Set([...stopped.map((d) => whyStopped(d, t)), ...said.map((n) => whatAddonSaid(n, t))])];
  if (reasons.length === 0) return null;

  const checkAgain = () => {
    setAsking(true);
    void Promise.all(stopped.map(({ client, key }) => checkDebrid(client, key, true))).finally(() => {
      setAsking(false);
      onRefresh();
    });
  };
  const only = stopped.length === 1 && said.length === 0 ? stopped[0] : null;
  const canShow = hidden > 0 || said.some((n) => n.hides > 0 && n.reason !== "error");
  const body = only
    ? only.status.state === "badKey"
      ? t("Your addons go on with the keys they have. Copy a new key from your account and save it in the settings.")
      : t("Its sources are hidden because they won't play. They come back as soon as you renew.")
    : stopped.length === 0 && said.every((n) => n.reason === "error")
      ? others && t("The sources of your other addons are below.")
      : said.length === 0
        ? hidden > 0 && t("Their sources are hidden because they won't play.")
        : t("Sources that won't play are hidden. Set the addon up again with a working key.");

  return (
    <section role="status" className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-lg border border-amber-300/30 bg-amber-400/10 px-5 py-4">
      <TriangleAlert size={20} className="shrink-0 text-amber-200" aria-hidden />
      <div className="flex min-w-60 flex-1 flex-col gap-1">
        {reasons.map((reason) => (
          <p key={reason} className="text-label font-semibold text-ink">
            {reason}
          </p>
        ))}
        {body && <p className="text-label text-ink-muted">{body}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!forKid && stopped.length > 0 && <Action main onClick={() => openSettings("streaming")}>{t("Open settings")}</Action>}
        {!forKid && stopped.length === 0 && <Action main onClick={() => setView("addons")}>{t("Open the addons")}</Action>}
        {!forKid && only && (
          <Action onClick={() => void openUrl(ACCOUNT[only.client.slug])}>
            {only.status.state === "badKey" ? t("Open the account") : t("Renew")}
          </Action>
        )}
        {canShow && <Action onClick={onShowHidden}>{t("Show them anyway")}</Action>}
        <Action onClick={stopped.length > 0 ? checkAgain : onRefresh} disabled={asking}>
          {asking && <Loader2 size={14} className="animate-spin" />}
          {t("Check again")}
        </Action>
      </div>
    </section>
  );
}

function Action({ main, onClick, disabled, children }: { main?: boolean; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={`btn ${main ? "btn-primary" : "btn-glass"}`}>
      {children}
    </button>
  );
}
