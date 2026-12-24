import { Check, Loader2, Plus, Settings2 } from "lucide-react";
import { useState } from "react";
import { AddonLogo, resolveAddonLogo } from "@/components/addon-logo";
import { AddonStarBadge } from "@/components/addon-star-badge";
import { CardArtBackdrop } from "@/components/card-art-backdrop";
import type { ResolvedAddon } from "@/lib/addons-store/store";
import { useT } from "@/lib/i18n";
import { idOf, nameOf, subtitleFromManifest } from "./addons-utils";
import { FitText } from "@/components/fit-text";

export function TileCard({
  resolved,
  onOpen,
  onInstall,
  installed,
}: {
  resolved: ResolvedAddon;
  onOpen: () => void;
  onInstall: () => void | Promise<void>;
  installed: boolean;
}) {
  const t = useT();
  const description = resolved.manifest?.description ?? subtitleFromManifest(resolved);
  const [installing, setInstalling] = useState(false);
  const configurable =
    !!resolved.manifest?.behaviorHints?.configurable ||
    !!resolved.manifest?.behaviorHints?.configurationRequired;

  const handle = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (installed || installing) return;
    if (configurable) {
      onOpen();
      return;
    }
    setInstalling(true);
    try {
      await onInstall();
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onOpen()}
      className="group relative border border-edge-soft hover:border-edge flex cursor-pointer flex-col gap-4 overflow-hidden rounded-xl bg-elevated p-5 transition-colors duration-200 hover:bg-raised"
    >
      <CardArtBackdrop
        logo={resolveAddonLogo(resolved.manifest?.logo, resolved.transportUrl)}
        background={resolved.manifest?.background}
      />
      <div className="relative flex items-center gap-4">
        <AddonLogo
          addonId={idOf(resolved)}
          addonName={nameOf(resolved)}
          manifestLogo={resolveAddonLogo(resolved.manifest?.logo, resolved.transportUrl)}
          size="tile"
        />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
          <FitText lines={2} className="text-field font-semibold leading-tight text-ink">
            {nameOf(resolved)}
          </FitText>
          <AddonStarBadge manifestId={resolved.manifest?.id} size="xs" />
        </div>
      </div>
      <p className="relative line-clamp-3 text-body text-ink-muted">{description}</p>
      <button
        onClick={handle}
        disabled={installed || installing}
        className={`btn btn-sm relative mt-auto self-start ${installed ? "disabled:opacity-100" : configurable ? "" : "btn-primary"}`}
      >
        {installed ? (
          <>
            <Check size={14} strokeWidth={2.4} />
            {t("Installed")}
          </>
        ) : installing ? (
          <>
            <Loader2 size={14} strokeWidth={2.2} className="animate-spin" />
            {t("Installing")}
          </>
        ) : configurable ? (
          <>
            <Settings2 size={14} strokeWidth={2.2} />
            {t("Set up")}
          </>
        ) : (
          <>
            <Plus size={14} strokeWidth={2.4} />
            {t("Install")}
          </>
        )}
      </button>
    </div>
  );
}
