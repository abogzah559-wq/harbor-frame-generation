import { ArrowUpDown, Settings2, Puzzle, SearchX } from "lucide-react";
import { useState } from "react";
import { AddonLogo, resolveAddonLogo } from "@/components/addon-logo";
import { HoverTooltip } from "@/components/hover-tooltip";
import { isAddonEnabled, setAddonEnabled } from "@/lib/addon-store";
import type { ResolvedAddon } from "@/lib/addons-store/store";
import { useT } from "@/lib/i18n";
import { addonKey, idOf, nameOf, subtitleFromManifest } from "./addons-utils";
import { FitText } from "@/components/fit-text";

export function InstalledPane({
  installed,
  search,
  onOpen,
  onUninstall,
  onManage,
  onReorder,
}: {
  installed: ResolvedAddon[];
  search?: string | null;
  onOpen: (id: string) => void;
  onUninstall: (r: ResolvedAddon) => Promise<void>;
  onManage?: (r: ResolvedAddon) => void;
  onReorder?: () => void;
}) {
  const t = useT();
  const q = search?.trim().toLowerCase() ?? "";
  const filtered = q
    ? installed.filter((r) => {
        const name = (r.manifest?.name ?? "").toLowerCase();
        const desc = (r.manifest?.description ?? "").toLowerCase();
        const id = (r.manifest?.id ?? r.curated?.id ?? "").toLowerCase();
        return name.includes(q) || desc.includes(q) || id.includes(q);
      })
    : installed;
  if (installed.length === 0) {
    return (
      <div className="empty-state">
        <Puzzle size={44} strokeWidth={1.5} aria-hidden />
        <h2>{t("No addons installed yet")}</h2>
        <p>{t("Head to Discover. Cinemeta and OpenSubtitles cover the basics; Torrentio + a debrid key cover almost everything else.")}</p>
      </div>
    );
  }
  if (filtered.length === 0) {
    return (
      <div className="empty-state">
        <SearchX size={44} strokeWidth={1.5} aria-hidden />
        <h2>{t("No installed addon matches that.")}</h2>
        <p>{t("Clear the search to see all {n} installed.", { n: installed.length })}</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {onReorder && (
        <div className="flex justify-end">
          <button
            onClick={onReorder}
            title={t("Change the order addons are tried in")}
            className="btn btn-sm shrink-0"
          >
            <ArrowUpDown size={16} strokeWidth={2} />
            {t("Reorder")}
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {filtered.map((r) => (
          <InstalledRow
            key={addonKey(r)}
            resolved={r}
            onOpen={onOpen}
            onUninstall={onUninstall}
            onManage={onManage}
          />
        ))}
      </div>
    </div>
  );
}

function InstalledRow({
  resolved,
  onOpen,
  onUninstall,
  onManage,
}: {
  resolved: ResolvedAddon;
  onOpen: (id: string) => void;
  onUninstall: (r: ResolvedAddon) => Promise<void>;
  onManage?: (r: ResolvedAddon) => void;
}) {
  const t = useT();
  const r = resolved;
  const [busy, setBusy] = useState(false);
  const [enabled, setEnabled] = useState(() => isAddonEnabled(r.transportUrl));
  const isConfigurable =
    r.manifest?.behaviorHints?.configurable === true ||
    r.manifest?.behaviorHints?.configurationRequired === true;
  const transportUrl = r.transportUrl;

  const handleUninstall = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    try {
      await onUninstall(r);
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !enabled;
    setEnabled(next);
    setAddonEnabled(r.transportUrl, next);
    window.dispatchEvent(
      new CustomEvent("harbor:addons-changed", { detail: { id: idOf(r), enabled: next } }),
    );
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => !busy && onOpen(idOf(r))}
      onKeyDown={(e) => !busy && (e.key === "Enter" || e.key ===" ") && onOpen(idOf(r))}
      className={`flex items-center gap-4 rounded-xl border bg-elevated px-5 py-4 text-start transition-colors ${
        busy
          ? "border-edge-soft cursor-wait opacity-60"
          : "border-edge-soft cursor-pointer hover:border-edge hover:bg-raised"
      }`}
    >
      <div className={enabled ? "" : "opacity-45 transition-opacity"}>
        <AddonLogo
          addonId={idOf(r)}
          addonName={nameOf(r)}
          manifestLogo={resolveAddonLogo(r.manifest?.logo, r.transportUrl)}
          size="lg"
        />
      </div>
      <div className={`flex min-w-0 flex-1 flex-col gap-0.5 ${enabled ? "" : "opacity-55"}`}>
        <FitText data-no-translate className="text-field font-semibold text-ink">{nameOf(r)}</FitText>
        <span className="truncate text-caption text-ink-subtle">
          {enabled ? subtitleFromManifest(r) : t("Off · catalogs and streams hidden")}
        </span>
      </div>
      {!busy && (
        <HoverTooltip
          side="top"
          align="center"
          className="shrink-0"
          label={enabled ? t("Enabled") : t("Disabled")}
          sublabel={enabled ? t("Click to turn off") : t("Click to turn on")}
        >
          <button
            onClick={handleToggle}
            role="switch"
            aria-checked={enabled}
            aria-label={enabled ? t("Turn {name} off", { name: nameOf(r) }) : t("Turn {name} on", { name: nameOf(r) })}
            className={`relative h-[22px] w-10 shrink-0 rounded-full outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-accent/50 ${
              enabled ? "bg-accent" : "bg-edge/70 ring-1 ring-inset ring-edge-soft"
            }`}
          >
            <span
              className={`absolute start-[3px] top-[3px] h-4 w-4 rounded-full bg-ink shadow-[0_1px_2px_rgba(0,0,0,0.5)] transition-transform duration-200 ${
                enabled ? "translate-x-[18px] rtl:-translate-x-[18px]" : "translate-x-0"
              }`}
            />
          </button>
        </HoverTooltip>
      )}
      {isConfigurable && transportUrl && onManage && !busy && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onManage(r);
          }}
          title={t("Re-configure this addon and apply the updated link")}
          className="btn btn-sm btn-quiet"
        >
          <Settings2 size={16} strokeWidth={2} />
          {t("Manage")}
        </button>
      )}
      <button
        onClick={handleUninstall}
        disabled={busy}
        className={busy ? "btn btn-sm text-danger" : "btn btn-sm group/pill hover:bg-danger/15 hover:text-danger focus-visible:bg-danger/15 focus-visible:text-danger"}
      >
        {busy ? (
          <>
            <span>{t("Uninstalling")}</span>
            <DotsAnim />
          </>
        ) : (
          <span className="grid *:col-start-1 *:row-start-1">
            <span className="group-hover/pill:invisible group-focus-visible/pill:invisible">{t("Installed")}</span>
            <span className="invisible group-hover/pill:visible group-focus-visible/pill:visible">{t("Remove")}</span>
          </span>
        )}
      </button>
    </div>
  );
}

function DotsAnim() {
  return (
    <span className="inline-flex w-3 items-center">
      <span className="dots-anim text-body leading-none">...</span>
    </span>
  );
}
