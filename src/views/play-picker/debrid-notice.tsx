import { Loader2, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { checkDebrid } from "@/lib/debrid/status";
import { useStoppedDebrids, type StoppedDebrid } from "@/lib/debrid/registry";
import type { DebridSlug } from "@/lib/debrid/types";
import { useT } from "@/lib/i18n";
import { shortDate } from "@/lib/i18n/format";
import { openUrl } from "@/lib/window";

const ACCOUNT: Record<DebridSlug, string> = {
  rd: "https://real-debrid.com/premium",
  tb: "https://torbox.app/subscription",
  ad: "https://alldebrid.com/offer/",
  pm: "https://www.premiumize.me/premium",
  dl: "https://debrid-link.com/webapp/premium",
};

/** Says why the servers of a saved debrid service are missing. */
export function DebridNotice() {
  const stopped = useStoppedDebrids();
  return stopped.map((d) => <Notice key={d.client.slug} debrid={d} />);
}

function Notice({ debrid }: { debrid: StoppedDebrid }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const { client, key, status } = debrid;
  const name = client.name;
  const title =
    status.state === "badKey"
      ? t("{name} no longer accepts your key.", { name })
      : status.state === "none"
        ? t("Your {name} account has no subscription.", { name })
        : status.until
          ? t("Your {name} subscription ended on {date}.", { name, date: shortDate(status.until * 1000) })
          : t("Your {name} subscription has ended.", { name });
  const body =
    status.state === "badKey"
      ? t("Copy a new key from your account and save it in the settings.")
      : t("Its servers are hidden because they won't play. They come back as soon as you renew.");
  const check = () => {
    setAsking(true);
    void checkDebrid(client, key, true).finally(() => setAsking(false));
  };
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border border-amber-300/30 bg-amber-400/10 px-5 py-4"
    >
      <TriangleAlert size={18} className="shrink-0 text-amber-200" aria-hidden />
      <div className="flex min-w-60 flex-1 flex-col gap-0.5">
        <span className="text-label font-semibold text-ink">{title}</span>
        <span className="text-label text-ink-muted">{body}</span>
      </div>
      <button
        type="button"
        onClick={() => void openUrl(ACCOUNT[client.slug])}
        className="btn btn-primary"
      >
        {status.state === "badKey" ? t("Open the account") : t("Renew")}
      </button>
      <button
        type="button"
        onClick={check}
        disabled={asking}
        className="btn btn-glass"
      >
        {asking && <Loader2 size={13} className="animate-spin" />}
        {t("Check again")}
      </button>
    </div>
  );
}
