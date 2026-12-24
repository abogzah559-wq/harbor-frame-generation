import { ArrowUpRight, Check, Loader2, Plus, Star } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { FitText } from "@/components/fit-text";
import stremioAddonsLogo from "@/assets/stremio-addons-net.png";
import { Row } from "@/components/row";
import { addonSiteUrl, listAddons, type SAAddon } from "@/lib/providers/stremio-addons";
import { fetchManifestAt, installAddon, manifestToConfigureUrl } from "@/lib/addon-store";
import { openInstallerViewport } from "@/components/installer-viewport";
import { PictureImg } from "@/components/picture";
import { openUrl } from "@/lib/window";
import { formatNumber, t, t as uiText } from "@/lib/i18n";
import { errorText } from "@/lib/i18n/errors";
import { contentType } from "@/lib/i18n/content-type";

const SITE_NAME = "stremio-addons.net";
const SITE_URL = "https://stremio-addons.net";

type SortMode = "stars" | "createdAt";

const TABS: Array<{ id: SortMode; label: string; sub: string }> = [
  { id: "stars", label: "Top rated", sub: "Highest community stars" },
  { id: "createdAt", label: "Just added", sub: "Newest manifests" },
];

export function CommunityAddonsRail({
  installedIds,
  onChange,
  onOpen,
}: {
  installedIds: Set<string>;
  onChange?: () => void;
  onOpen?: (manifestId: string) => void;
}) {
  const [sortMode, setSortMode] = useState<SortMode>("stars");
  const [items, setItems] = useState<SAAddon[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setItems(null);
    setError(null);
    listAddons({
      limit: 24,
      sort_by: sortMode,
      order: "desc",
      nsfw: "exclude",
    })
      .then((r) => {
        if (cancelled) return;
        setItems(r.addons);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Couldn't reach stremio-addons.net");
      });
    return () => {
      cancelled = true;
    };
  }, [sortMode]);

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => openUrl(SITE_URL)}
            aria-label={t("Open {name}", { name: SITE_NAME })}
            className="group/logo relative h-14 w-14 shrink-0 overflow-hidden rounded-full ring-1 ring-edge-soft transition-all hover:-translate-y-0.5 hover:ring-2 hover:ring-accent/50 hover:shadow-[0_12px_28px_-12px_var(--color-accent-soft)]"
          >
            <img
              src={stremioAddonsLogo}
              alt={SITE_NAME}
              draggable={false}
              className="absolute inset-0 h-full w-full object-cover"
            />
          </button>
          <div className="flex flex-col gap-1">
            <span className="text-body font-semibold text-accent">
              {uiText("Community ratings")}
            </span>
            <h3 className="section-title">
              {t("Top on")}{" "}
              <button
                type="button"
                onClick={() => openUrl(SITE_URL)}
                className="font-semibold text-ink underline decoration-accent/60 decoration-2 underline-offset-4 transition-colors hover:text-accent hover:decoration-accent"
              >
                {SITE_NAME}
              </button>
            </h3>
            <p className="max-w-[52ch] text-body text-ink-muted">
              {t("Ranked by the community of {site}.", { site: SITE_NAME })}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <TabBar value={sortMode} onChange={setSortMode} />
          <button
            type="button"
            onClick={() => openUrl(SITE_URL)}
            className="btn btn-sm btn-quiet -me-4"
          >
            <ArrowUpRight size={16} strokeWidth={2} className="dir-icon" />
            {uiText("Browse all")}
          </button>
        </div>
      </div>

      {error ? (
        <ErrorState message={error} />
      ) : items === null ? (
        <SkeletonRow />
      ) : items.length === 0 ? (
        <EmptyState />
      ) : (
        <RailScroller
          items={items}
          installedIds={installedIds}
          onChange={onChange}
          onOpen={onOpen}
        />
      )}
    </section>
  );
}

function TabBar({ value, onChange }: { value: SortMode; onChange: (v: SortMode) => void }) {
  return (
    <div className="flex items-center gap-2">
      {TABS.map((t) => {
        const active = value === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            title={uiText(t.sub)}
            className={`chip chip-quiet ${active ? "chip-on" : ""}`}
          >
            {uiText(t.label)}
          </button>
        );
      })}
    </div>
  );
}

function RailScroller({
  items,
  installedIds,
  onChange,
  onOpen,
}: {
  items: SAAddon[];
  installedIds: Set<string>;
  onChange?: () => void;
  onOpen?: (manifestId: string) => void;
}) {
  return (
    <Row min={280} shape="wide" arrowsAlways arrowsAt={67}>
      {items.map((a) => (
        <CommunityCard
          key={a.uuid}
          addon={a}
          installed={isInstalled(a, installedIds)}
          onChange={onChange}
          onOpen={onOpen}
        />
      ))}
    </Row>
  );
}

function isInstalled(a: SAAddon, installedIds: Set<string>): boolean {
  const id = a.manifest?.id;
  if (!id) return false;
  return installedIds.has(id);
}

function CommunityCard({
  addon,
  installed,
  onChange,
  onOpen,
}: {
  addon: SAAddon;
  installed: boolean;
  onChange?: () => void;
  onOpen?: (manifestId: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const m = addon.manifest;
  const name = m?.name ?? addon.slug;
  const description = m?.description ?? "";
  const logo = m?.logo;
  const background = m?.background;
  const types = useMemo(() => {
    const list = Array.isArray(m?.types) ? m!.types! : [];
    return list.slice(0, 3);
  }, [m?.types]);

  const install = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!m?.id || busy) return;
    setBusy(true);
    try {
      let hints = (m as { behaviorHints?: { configurable?: boolean; configurationRequired?: boolean } })
        .behaviorHints;
      if (!hints) {
        const full = await fetchManifestAt(addon.manifestUrl).catch(() => null);
        hints = full?.behaviorHints;
      }
      if (hints?.configurable === true || hints?.configurationRequired === true) {
        openInstallerViewport(manifestToConfigureUrl(addon.manifestUrl), name, logo ?? null);
        return;
      }
      await installAddon(m.id, addon.manifestUrl);
      window.dispatchEvent(new CustomEvent("harbor:addons-changed", { detail: { id: m.id, installed: true } }));
      onChange?.();
    } catch (err) {
      console.warn("[community-rail] install failed", err);
    } finally {
      setBusy(false);
    }
  };

  const openDetail = () => {
    if (m?.id && onOpen) onOpen(m.id);
    else openUrl(addonSiteUrl(addon.slug));
  };
  return (
    <article
      role="button"
      tabIndex={0}
      onClick={openDetail}
      onKeyDown={(e) => (e.key === "Enter" || e.key ===" ") && openDetail()}
      className="group relative flex h-[252px] w-full cursor-pointer flex-col overflow-hidden rounded-xl border border-edge-soft bg-surface transition-all hover:-translate-y-0.5 hover:border-edge hover:shadow-[0_18px_40px_-22px_rgba(0,0,0,0.35)]"
    >
      <div
        className="relative h-24 w-full"
        style={
          background
            ? { backgroundImage: `url(${background})`, backgroundSize: "cover", backgroundPosition: "center" }
            : { background: "linear-gradient(135deg, var(--color-elevated), var(--color-raised))" }
        }
      >
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-surface via-surface/30 to-transparent" />
        <div className="absolute end-2.5 top-2.5 flex items-center gap-1 rounded-full bg-canvas/70 px-2 py-0.5 text-caption font-bold text-accent ring-1 ring-accent/30">
          <Star size={10} strokeWidth={2.6} fill="currentColor" className="harbor-rating-star" />
          {formatNumber(addon.stars)}
        </div>
        {logo && (
          <PictureImg
            src={logo}
            className="absolute bottom-2.5 start-3.5 h-10 w-10 rounded-lg bg-canvas/80 object-contain p-1 ring-1 ring-edge-soft"
          />
        )}
      </div>
      <div className="flex min-h-[120px] flex-1 flex-col gap-2 px-3.5 py-3">
        <div className="flex min-w-0 flex-col">
          <button data-no-translate
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openUrl(addonSiteUrl(addon.slug));
            }}
            className="text-start text-label font-semibold leading-tight text-ink transition-colors hover:text-accent hover:underline hover:underline-offset-4"
            title={t("Open {name} on {site}", { name, site: SITE_NAME })}
          >
            <FitText lines={2}>{name}</FitText>
          </button>
          {description && (
            <span className="mt-0.5 line-clamp-2 text-caption leading-[22px] text-ink-subtle">
              {description}
            </span>
          )}
        </div>
        <div className="mt-auto flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {types.map((t) => (
              <span
                key={t}
                className="rounded-full bg-elevated/60 px-1.5 py-0.5 text-micro font-semibold text-ink-subtle"
              >
                {contentType(t)}
              </span>
            ))}
          </div>
          {installed ? (
            <span className="flex h-8 items-center gap-1 rounded-full bg-accent/15 px-2.5 text-caption font-semibold text-accent">
              <Check size={11} strokeWidth={2.6} />
              {uiText("Installed")}
            </span>
          ) : (
            <button
              type="button"
              onClick={install}
              disabled={busy || !m?.id}
              className="btn btn-sm btn-primary"
            >
              {busy ? (
                <Loader2 size={14} strokeWidth={2.4} className="animate-spin" />
              ) : (
                <Plus size={14} strokeWidth={2.4} />
              )}
              {uiText("Install")}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function SkeletonRow() {
  return (
    <div className="flex gap-5 overflow-hidden">
      {Array.from({ length: 6 }).map((_, i) => (
        <div
          key={i}
          className="harbor-loading h-[252px] w-[300px] shrink-0 rounded-xl"
        />
      ))}
    </div>
  );
}

function EmptyState() {
  return (
    <p className="empty-note">
      {uiText("No addons match these filters right now.")}
    </p>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <p className="empty-note">
      {t("{site} is not answering right now. Try again in a moment.", { site: SITE_NAME })}
      <br />
      <span className="text-caption opacity-70">({errorText(message)})</span>
    </p>
  );
}
