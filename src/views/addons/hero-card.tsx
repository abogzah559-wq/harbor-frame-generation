import { ChevronRight, Plus } from "lucide-react";
import { AddonLogo, resolveAddonLogo } from "@/components/addon-logo";
import { AddonStarBadge } from "@/components/addon-star-badge";
import type { ResolvedAddon } from "@/lib/addons-store/store";
import { useT } from "@/lib/i18n";
import { idOf } from "./addons-utils";
import { TorrentioHeroArt } from "./torrentio-hero-art";

export function HeroCard({
  resolved,
  onOpen,
  onInstall,
  onUninstall,
  installed,
}: {
  resolved: ResolvedAddon;
  onOpen: () => void;
  onInstall: () => void;
  onUninstall: () => void;
  installed: boolean;
}) {
  const t = useT();
  const c = resolved.curated;
  if (!c?.hero) return null;
  const isTorrentio = idOf(resolved) === "com.stremio.torrentio.addon";
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => (e.key === "Enter" || e.key ===" ") && onOpen()}
      className="group relative border border-edge-soft hover:border-edge flex min-h-[280px] w-full cursor-pointer overflow-hidden rounded-xl bg-surface text-start"
    >
      {isTorrentio ? (
        <TorrentioHeroArt />
      ) : (
        <>
          <div
            aria-hidden
            className={`absolute inset-y-0 end-0 w-1/2 opacity-60 bg-gradient-to-l rtl:bg-gradient-to-r ${c.hero.accent}`}
          />
          <div className="absolute inset-y-0 end-0 w-2/3 bg-gradient-to-l rtl:bg-gradient-to-r from-transparent to-surface" />
          <div className="pointer-events-none absolute end-[8%] top-1/2 hidden -translate-y-1/2 md:block">
            <AddonLogo
              addonId={resolved.curated?.id ?? ""}
              addonName={resolved.manifest?.name ?? c.hero.title}
              manifestLogo={resolveAddonLogo(resolved.manifest?.logo, resolved.transportUrl)}
              size="4xl"
            />
          </div>
        </>
      )}

      <div className="relative z-10 flex flex-1 flex-col justify-center gap-6 p-10">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-body font-semibold text-accent">
              {t(c.hero.eyebrow)}
            </span>
            <AddonStarBadge manifestId={resolved.manifest?.id} size="md" />
          </div>
          <h2 className="font-display text-page font-bold leading-[1.35] text-ink">
            {c.hero.title}
          </h2>
          <p className="max-w-[26rem] text-field leading-relaxed text-ink-muted">
            {t(c.hero.subtitle)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={(e) => {
              e.stopPropagation();
              installed ? onUninstall() : onInstall();
            }}
            className={installed ? "btn hover:bg-danger/15 hover:text-danger" : "btn btn-primary"}
          >
            {!installed && <Plus size={18} strokeWidth={2} />}
            {installed ? t("Installed") : t("Get")}
          </button>
          <span className="btn btn-quiet group-hover:text-ink">
            {t("View details")}
            <ChevronRight size={18} strokeWidth={2} className="transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100" />
          </span>
        </div>
      </div>
    </div>
  );
}
