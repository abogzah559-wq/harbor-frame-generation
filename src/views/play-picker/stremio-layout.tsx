import { ChevronDown } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnchoredMenu } from "@/components/anchored-menu";
import { addonLogoSrc, resolveAddonLogo } from "@/components/addon-logo";
import type { Addon } from "@/lib/addons";
import type { ScoredStream } from "@/lib/streams/types";
import { StremioRow } from "./stremio-row";
import { FACET_DIMS, facetOptions, matchesFacets, type FacetState } from "./stream-facets";
import { addonInstanceKey, buildAddonOptions } from "./picker-utils";
import { useSettings } from "@/lib/settings";
import { matchesCustomFilter, type CustomStreamFilter } from "@/lib/streams/custom-filters";
import { FacetMenuRow } from "./facet-menu-row";
import { FilterBuilder } from "./filter-builder";
import { FitText } from "@/components/fit-text";
import { t } from "@/lib/i18n";

export function StremioLayout({
  streams,
  addons,
  pipelineDone,
  loadingAddonCount,
  failedStreams,
  preserveOrder,
  matchFor,
  onPlay,
  tools,
  download = false,
}: {
  streams: ScoredStream[];
  addons: Addon[] | null;
  pipelineDone: boolean;
  loadingAddonCount: number;
  failedStreams: Set<ScoredStream>;
  preserveOrder?: boolean;
  matchFor?: (s: ScoredStream) => "same" | "close" | null;
  onPlay: (stream: ScoredStream) => void;
  /** Beside the choice of the addon. */
  tools?: ReactNode;
  download?: boolean;
}) {
  const [filter, setFilter] = useState<string>("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const filterButton = useRef<HTMLButtonElement>(null);
  const [facet, setFacet] = useState<FacetState>({});
  const { settings, update } = useSettings();
  const customFilters = settings.customStreamFilters;
  const [activeFilterId, setActiveFilterId] = useState<string | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingFilter, setEditingFilter] = useState<CustomStreamFilter | null>(null);
  const activeFilter = customFilters.find((f) => f.id === activeFilterId) ?? null;
  const addonLogoMap = useMemo(() => {
    const m = new Map<string, string | null>();
    for (const a of addons ?? []) {
      const logo = resolveAddonLogo(a.manifest.logo, a.transportUrl);
      if (a.transportUrl) m.set(a.transportUrl, logo);
      if (!m.has(a.manifest.id)) m.set(a.manifest.id, logo);
    }
    return m;
  }, [addons]);
  const addonRank = useMemo(() => {
    const m = new Map<string, number>();
    (addons ?? []).forEach((a, i) => {
      if (a.transportUrl) m.set(a.transportUrl, i);
    });
    return m;
  }, [addons]);
  const addonOptions = useMemo(() => buildAddonOptions(streams, addonRank), [streams, addonRank]);
  const addonFiltered = useMemo(
    () => (filter === "all" ? streams : streams.filter((s) => addonInstanceKey(s) === filter)),
    [streams, filter],
  );
  const customFiltered = useMemo(
    () => (activeFilter ? addonFiltered.filter((s) => matchesCustomFilter(s, activeFilter)) : addonFiltered),
    [addonFiltered, activeFilter],
  );
  const facetData = useMemo(
    () =>
      FACET_DIMS.map((dim) => {
        const base = customFiltered.filter((s) => matchesFacets(s, facet, dim.key));
        return { dim, options: facetOptions(base, dim), total: base.length, value: facet[dim.key] ?? "all" };
      }),
    [customFiltered, facet],
  );
  useEffect(() => {
    for (const f of facetData) {
      if (f.value !== "all" && !f.options.some((o) => o.key === f.value)) {
        setFacet((prev) => ({ ...prev, [f.dim.key]: "all" }));
      }
    }
  }, [facetData]);
  useEffect(() => {
    if (activeFilterId && !customFilters.some((f) => f.id === activeFilterId)) setActiveFilterId(null);
  }, [customFilters, activeFilterId]);
  const visibleStreams = useMemo(() => {
    const filtered = customFiltered.filter((s) => matchesFacets(s, facet));
    if (filter !== "all") return filtered;
    // Sources that start at once (cached on a debrid: ⚡ / "instant", or a
    // Torrentio debrid link) always come first; addon order decides after.
    const instant = (s: ScoredStream) =>
      isInstantText(s) || Object.values(s.cached ?? {}).some(Boolean) || /\[(\+(RD|AD|PM|DL|TB)|(RD|AD|PM|DL|TB)\+)\]/.test(s.name ?? "");
    if (preserveOrder) {
      return [...filtered.filter(instant), ...filtered.filter((s) => !instant(s))];
    }
    const downloadRx = /[⏳⌛⬇⏬🔽📥]|\bdownload(ing)?\b|\bqueued?\b|\bnot[\s_-]?cached\b/iu;
    const isDownload = (s: ScoredStream) => {
      const haystack = `${s.name ?? ""} ${s.title ?? ""} ${s.description ?? ""}`;
      return downloadRx.test(haystack);
    };
    return filtered.slice().sort((a, b) => {
      const aw = /watchhub/i.test(a.addonId) || /watchhub/i.test(a.addonName ?? "") ? 1 : 0;
      const bw = /watchhub/i.test(b.addonId) || /watchhub/i.test(b.addonName ?? "") ? 1 : 0;
      if (aw !== bw) return aw - bw;
      const ad = isDownload(a) ? 1 : 0;
      const bd = isDownload(b) ? 1 : 0;
      if (ad !== bd) return ad - bd;
      const ain = instant(a) ? 1 : 0;
      const bin = instant(b) ? 1 : 0;
      if (ain !== bin) return bin - ain;
      const ar = addonRank.get(a.addonUrl ?? "") ?? 9999;
      const br = addonRank.get(b.addonUrl ?? "") ?? 9999;
      if (ar !== br) return ar - br;
      const ai = isInstantText(a) ? 1 : 0;
      const bi = isInstantText(b) ? 1 : 0;
      if (ai !== bi) return bi - ai;
      return 0;
    });
  }, [customFiltered, facet, filter, addonRank, preserveOrder]);
  const filterLabel = filter === "all"
    ? t("All")
    : addonOptions.find((o) => o.id === filter)?.name ?? t("All");
  const filterLogo = filter === "all" ? null : addonLogoMap.get(filter) ?? null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-stretch gap-3">
        <button
          ref={filterButton}
          onClick={() => setFilterOpen((v) => !v)}
          aria-expanded={filterOpen}
          className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-lg border border-edge-soft bg-elevated px-4 py-3 text-start text-field font-medium text-ink transition-colors hover:bg-raised"
        >
          <div className="flex min-w-0 items-center gap-3">
            <CircleLogo
              addonId={filter === "all" ? null : filter}
              addonName={filterLabel}
              logo={filterLogo}
            />
            <FitText>{filterLabel}</FitText>
          </div>
          <ChevronDown
            size={18}
            strokeWidth={2.2}
            className={`shrink-0 text-ink-muted transition-transform duration-200 ${
              filterOpen ? "rotate-180" : ""
            }`}
          />
        </button>
        {tools}
        <AnchoredMenu anchorRef={filterButton} open={filterOpen} onClose={() => setFilterOpen(false)}>
          <div className="menu-card">
            <AddonRow
              id={null}
              name={t("All sources")}
              count={streams.length}
              on={filter === "all"}
              onPick={() => {
                setFilter("all");
                setFilterOpen(false);
              }}
            />
            {addonOptions.map((opt) => (
              <AddonRow
                key={opt.id}
                id={opt.id}
                name={opt.name}
                logo={addonLogoMap.get(opt.id)}
                count={opt.count}
                on={filter === opt.id}
                onPick={() => {
                  setFilter(opt.id);
                  setFilterOpen(false);
                }}
              />
            ))}
          </div>
        </AnchoredMenu>
      </div>
      <FacetMenuRow
        facets={facetData}
        onFacet={(key, v) => setFacet((prev) => ({ ...prev, [key]: v }))}
        filters={customFilters}
        activeFilterId={activeFilterId}
        onSelectFilter={setActiveFilterId}
        onNewFilter={() => {
          setEditingFilter(null);
          setBuilderOpen(true);
        }}
        onEditFilter={(f) => {
          setEditingFilter(f);
          setBuilderOpen(true);
        }}
      />
      <div className="flex flex-col gap-3">
        {visibleStreams.map((s, i) => (
          <StremioRow
            key={`${s.url ?? s.infoHash ?? s.title}-${i}`}
            stream={s}
            failed={failedStreams.has(s)}
            addonLogo={addonLogoMap.get(s.addonUrl ?? "") ?? addonLogoMap.get(s.addonId) ?? null}
            match={matchFor ? matchFor(s) : null}
            onPlay={() => onPlay(s)}
            download={download}
            first={i === 0}
          />
        ))}
      </div>
      {!pipelineDone && (
        <PendingAddonsPill
          addons={addons}
          streams={streams}
          fallbackCount={loadingAddonCount}
        />
      )}
      <FilterBuilder
        open={builderOpen}
        initial={editingFilter}
        onClose={() => setBuilderOpen(false)}
        onSave={(f) => {
          const exists = customFilters.some((x) => x.id === f.id);
          update({
            customStreamFilters: exists
              ? customFilters.map((x) => (x.id === f.id ? f : x))
              : [...customFilters, f],
          });
          setActiveFilterId(f.id);
          setBuilderOpen(false);
        }}
        onDelete={(id) => {
          update({ customStreamFilters: customFilters.filter((x) => x.id !== id) });
          if (activeFilterId === id) setActiveFilterId(null);
          setBuilderOpen(false);
        }}
      />
    </div>
  );
}

function AddonRow({
  id,
  name,
  logo = null,
  count,
  on,
  onPick,
}: {
  id: string | null;
  name: string;
  logo?: string | null;
  count: number;
  on: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      aria-current={on}
      onClick={onPick}
      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-start text-label transition-colors hover:bg-raised ${
        on ? "font-semibold text-ink" : "text-ink-muted"
      }`}
    >
      <CircleLogo addonId={id} addonName={id ? name : t("All")} logo={logo} />
      <FitText className="flex-1">{name}</FitText>
      <span className="text-body tabular-nums text-ink-subtle">{count}</span>
    </button>
  );
}

function PendingAddonsPill({
  addons,
  streams,
  fallbackCount,
}: {
  addons: Addon[] | null;
  streams: ScoredStream[];
  fallbackCount: number;
}) {
  const pending = useMemo(() => {
    if (!addons || addons.length === 0) return [] as Addon[];
    const returned = new Set(streams.map((s) => s.addonId));
    return addons.filter((a) => {
      const id = a.manifest?.id;
      if (!id) return false;
      const hasStream = (a.manifest?.resources ?? []).some((r) =>
        typeof r === "string" ? r === "stream" : r.name === "stream",
      );
      if (!hasStream) return false;
      return !returned.has(id);
    });
  }, [addons, streams]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (pending.length <= 1) return;
    const timer = window.setInterval(() => setTick((v) => v + 1), 1800);
    return () => window.clearInterval(timer);
  }, [pending.length]);
  if (pending.length === 0 && fallbackCount === 0) return null;
  const current = pending.length > 0 ? pending[tick % pending.length] : null;
  return (
    <div className="pointer-events-none sticky bottom-3 z-10 mt-3 flex justify-center">
      <div
        key={current?.manifest?.id ?? "fallback"}
        className="pointer-events-auto inline-flex items-center gap-2.5 rounded-full border border-edge-soft bg-elevated/95 px-3 py-1.5 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.6)] animate-in fade-in slide-in-from-bottom-1 duration-200"
      >
        <Spinner />
        {current ? (
          <PendingChip addon={current} />
        ) : (
          <span className="text-body text-ink-muted">
            {fallbackCount > 0
              ? t("{n} addons still loading", { n: fallbackCount })
              : t("Loading more sources")}
          </span>
        )}
      </div>
    </div>
  );
}

function Spinner() {
  return (
    <span className="relative inline-block h-3 w-3">
      <span className="absolute inset-0 rounded-full border-[1.5px] border-edge" />
      <span className="absolute inset-0 animate-spin rounded-full border-[1.5px] border-transparent border-t-ink" />
    </span>
  );
}

function PendingChip({ addon }: { addon: Addon }) {
  const id = addon.manifest?.id ?? "";
  const name = addon.manifest?.name ?? id ?? "addon";
  const remoteLogo = resolveAddonLogo(addon.manifest?.logo, addon.transportUrl);
  const bundled = addonLogoSrc(id, name);
  const src = remoteLogo ?? bundled ?? null;
  return (
    <span className="flex items-center gap-2 text-body text-ink">
      <span className="text-ink-subtle">{t("Waiting for")}</span>
      <span className="flex items-center gap-1.5">
        {src ? (
          <img src={src} alt="" className="h-4 w-4 rounded-sm object-contain" />
        ) : (
          <span className="flex h-4 w-4 items-center justify-center rounded-sm bg-raised text-micro font-semibold text-ink-muted">
            {name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="font-medium text-ink">{t(name)}</span>
      </span>
    </span>
  );
}

function isInstantText(s: ScoredStream): boolean {
  const haystack = `${s.name ?? ""} ${s.title ?? ""} ${s.description ?? ""}`.toLowerCase();
  return /\binstant\b/.test(haystack) || haystack.includes("⚡");
}

function CircleLogo({
  addonId,
  addonName,
  logo,
}: {
  addonId: string | null;
  addonName: string;
  logo: string | null;
}) {
  const [remoteFailed, setRemoteFailed] = useState(false);
  if (addonId === null) {
    return (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-elevated ring-1 ring-edge-soft">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
          <rect x="3" y="3" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="2" className="text-ink-muted" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="2" className="text-ink-muted" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="2" className="text-ink-muted" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="2" className="text-ink-muted" />
        </svg>
      </div>
    );
  }
  const bundled = addonLogoSrc(addonId, addonName);
  const src = !remoteFailed && logo ? logo : bundled;
  if (!src) {
    const initial = (addonName || "?").trim().charAt(0).toUpperCase();
    return (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-elevated text-label font-bold text-ink-muted ring-1 ring-edge-soft">
        {initial}
      </div>
    );
  }
  return (
    <div className="flex h-9 w-9 shrink-0 overflow-hidden rounded-full bg-canvas ring-1 ring-edge-soft">
      <img
        src={src}
        alt={addonName}
        title={addonName}
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover"
        onError={() => {
          if (!remoteFailed && bundled) setRemoteFailed(true);
        }}
      />
    </div>
  );
}
