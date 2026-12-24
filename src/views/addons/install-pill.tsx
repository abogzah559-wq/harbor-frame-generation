import { Check, Loader2, Plus, Settings2, X } from "lucide-react";
import { useState } from "react";
import type { ResolvedAddon } from "@/lib/addons-store/store";
import { useT } from "@/lib/i18n";
import { withMinDuration } from "./addons-utils";

const MIN_INSTALL_FEEDBACK_MS = 650;

export function InstallPill({
  resolved,
  installed,
  onInstall,
  onUninstall,
  onOpen,
}: {
  resolved: ResolvedAddon;
  installed: boolean;
  onInstall: () => void | Promise<void>;
  onUninstall: () => void | Promise<void>;
  onOpen: () => void;
}) {
  const t = useT();
  const [busy, setBusy] = useState<"installing" | "removing" | null>(null);

  const runInstall = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (busy) return;
    setBusy("installing");
    try {
      await withMinDuration(onInstall(), MIN_INSTALL_FEEDBACK_MS);
    } finally {
      setBusy(null);
    }
  };

  const runUninstall = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (busy) return;
    setBusy("removing");
    try {
      await withMinDuration(onUninstall(), 450);
    } finally {
      setBusy(null);
    }
  };

  if (busy) {
    return (
      <button
        disabled
        className="btn btn-sm btn-quiet shrink-0"
      >
        <Loader2 size={14} strokeWidth={2.4} className="animate-spin" />
        {t(busy === "installing" ? "Installing" : "Removing")}
      </button>
    );
  }

  if (installed) {
    return (
      <button
        onClick={runUninstall}
        className="btn btn-sm group/pill shrink-0 hover:bg-danger/15 hover:text-danger"
      >
        <Check size={14} strokeWidth={2.6} className="block text-accent group-hover/pill:hidden" />
        <X size={14} strokeWidth={2.6} className="hidden group-hover/pill:block" />
        <span className="block group-hover/pill:hidden">{t("Installed")}</span>
        <span className="hidden group-hover/pill:block">{t("Remove")}</span>
      </button>
    );
  }
  const hints = resolved.manifest?.behaviorHints;
  const needsConfigure = hints?.configurable === true || hints?.configurationRequired === true;
  if (needsConfigure) {
    return (
      <button
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
        className="btn btn-sm"
      >
        <Settings2 size={14} strokeWidth={2.2} />
        {t("Set up")}
      </button>
    );
  }
  return (
    <button
      onClick={runInstall}
      className="btn btn-sm btn-primary"
    >
      <Plus size={14} strokeWidth={2.6} />
      {t("Install")}
    </button>
  );
}
