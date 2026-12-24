import { Check, SlidersHorizontal, Sparkles, Star, TrendingUp } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { AgeGateModal } from "@/components/age-gate-modal";
import { HarborLoader } from "@/components/harbor-loader";
import { useScrollMemory, useView } from "@/lib/view";
import { useSettings } from "@/lib/settings";
import { useT } from "@/lib/i18n";
import { wheelSideways } from "@/lib/scroll-dir";
import { useEdgeFade } from "@/lib/use-edge-fade";
import { SearchField } from "@/components/search-field";
import { AddonsMosaicBackdrop } from "@/components/addons-mosaic-backdrop";
import { CURATED_RAILS, heroEntry } from "@/lib/addons-store/curated";
import { useAddonsCatalog, buildRail, type ResolvedAddon } from "@/lib/addons-store/store";
import { useCategories } from "@/lib/providers/stremio-addons";
import { prefetchTopAddonLogos } from "@/lib/providers/addon-logo-prefetch";
import { relatedAddons, recommendedAddons } from "@/lib/addons-store/recommend";
import { loadDisplayOrder } from "@/lib/addons-store/reorder";
import { fetchManifestAt, installAddon, installFromUrl, loadInstalled, uninstallAddon } from "@/lib/addon-store";
import { useAuth } from "@/lib/auth";
import { AddByUrlBar } from "./addons/add-by-url-bar";
import { AddonDetail } from "./addons/addon-detail";
import { AddonInstallModal } from "./addons/install-modal";
import { OrganizeAddonsPage } from "./addons/organize/page";
import { consumeAddonsTab, type Tab, type ToastInfo } from "./addons/addons-types";
import { BrowsePane } from "./addons/browse-pane";
import { DiscoverPane } from "./addons/discover-pane";
import { InstalledPane } from "./addons/installed-pane";
import { Toaster } from "./addons/toaster";

export { requestAddonsTab } from "./addons/addons-types";

type BrowseModeId = "top" | "new" | "rising";

const BROWSE_MODES: Array<{
  id: BrowseModeId;
  label: string;
  sub: string;
  Icon: typeof Star;
}> = [
  { id: "top", label: "Top rated", sub: "By community stars", Icon: Star },
  { id: "rising", label: "Top rising", sub: "Most starred in 24 hours", Icon: TrendingUp },
  { id: "new", label: "Just added", sub: "Freshest on stremio-addons.net", Icon: Sparkles },
];

export function AddonsView() {
  const t = useT();
  const { settings, update } = useSettings();
  const { authKey } = useAuth();
  const { byId, installedIds, loading, refetch } = useAddonsCatalog(settings.showAdultAddons);
  const { addonDetailId, openAddonDetail, goBack } = useView();
  const [tab, setTab] = useState<Tab>(() => consumeAddonsTab() ?? "discover");

  useEffect(() => {
    const requested = consumeAddonsTab();
    if (requested) setTab(requested);
    void prefetchTopAddonLogos();
    void import("@/lib/providers/stremio-addons-index").then((m) =>
      m.ensureCommunityIndex().catch(() => undefined),
    );
  }, []);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [browseMode, setBrowseMode] = useState<BrowseModeId>("top");
  const saCategories = useCategories();
  const [filtersOpen, setFiltersOpen] = useState(true);
  const categoriesRef = useRef<HTMLDivElement>(null);
  useEdgeFade(categoriesRef, tab === "browse" && filtersOpen, saCategories);
  const scrollRef = useRef<HTMLElement>(null);
  useScrollMemory("addons", scrollRef);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
  }, [tab, categoryFilter]);
  useEffect(() => {
    if (!settings.showAdultAddons && categoryFilter === "nsfw") setCategoryFilter(null);
  }, [settings.showAdultAddons, categoryFilter]);
  const [query, setQuery] = useState("");
  const goToCategory = (cat: string) => {
    setCategoryFilter(cat);
    setTab("browse");
  };
  const [ageGateOpen, setAgeGateOpen] = useState(false);
  const [toast, setToast] = useState<ToastInfo | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [installModal, setInstallModal] = useState<
    | { kind: "install"; url: string }
    | { kind: "manage"; existing: { id: string; name: string; logo?: string | null; transportUrl: string } }
    | null
  >(null);
  const [reorderOpen, setReorderOpen] = useState(false);

  useEffect(() => {
    let unlisten: (() => void) | null = null;
    void import("@/lib/deep-link").then(({ onDeepLinkInstall, consumePendingDeepLink, clearPendingDeepLink }) => {
      const pending = consumePendingDeepLink();
      if (pending && !window.__harborInstallerOpen) {
        setInstallModal({ kind: "install", url: pending });
      }
      unlisten = onDeepLinkInstall((rawUrl) => {
        if (window.__harborInstallerOpen) return;
        clearPendingDeepLink();
        setInstallModal({ kind: "install", url: rawUrl });
      });
    });
    return () => {
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    const onChange = () => refetch();
    window.addEventListener("harbor:addons-changed", onChange);
    return () => window.removeEventListener("harbor:addons-changed", onChange);
  }, [refetch]);

  const showToast = (
    kind: "ok" | "error",
    text: string,
    addon?: { id: string; name: string; logo?: string | null },
  ) => {
    if (toastTimerRef.current != null) window.clearTimeout(toastTimerRef.current);
    setToast({ kind, text, addon });
    toastTimerRef.current = window.setTimeout(() => setToast(null), kind === "error" ? 5000 : 3000);
  };
  useEffect(() => () => {
    if (toastTimerRef.current != null) window.clearTimeout(toastTimerRef.current);
  }, []);

  const hero = useMemo(() => {
    const h = heroEntry();
    if (!h) return null;
    const r = byId.get(h.id);
    return r ? { entry: h, resolved: r } : null;
  }, [byId]);

  const places = useRef(new Map<string, number>());
  const railsData = useMemo(
    () =>
      CURATED_RAILS.map((rail) => ({
        rail,
        items: buildRail(byId, rail.id, places.current),
      })).filter((r) => r.items.length > 0),
    [byId],
  );

  const allAddons = useMemo(() => [...byId.values()], [byId]);

  const installed = useMemo(() => {
    const seq = [...loadDisplayOrder(), ...loadInstalled().map((e) => e.transportUrl)];
    const rank = new Map<string, number>();
    seq.forEach((url, i) => {
      if (!rank.has(url)) rank.set(url, i);
    });
    return allAddons
      .filter((r) => r.installed)
      .sort(
        (a, b) =>
          (rank.get(a.transportUrl) ?? Number.MAX_SAFE_INTEGER) -
          (rank.get(b.transportUrl) ?? Number.MAX_SAFE_INTEGER),
      );
  }, [allAddons]);
  const trimmedQuery = query.trim();
  useEffect(() => {
    if (trimmedQuery.length > 0 && tab !== "installed") setTab("browse");
  }, [trimmedQuery, tab]);

  const onInstall = async (r: ResolvedAddon) => {
    try {
      let manifest = r.manifest ?? null;
      if (!manifest?.behaviorHints) {
        manifest = await fetchManifestAt(r.transportUrl).catch(() => manifest);
      }
      const hints = manifest?.behaviorHints;
      if (hints?.configurable === true || hints?.configurationRequired === true) {
        openAddonDetail(manifest?.id ?? r.manifest?.id ?? r.curated?.id ?? r.transportUrl);
        return;
      }
      const addon = await installAddon(manifest?.id ?? r.manifest?.id ?? r.curated?.id ?? "", r.transportUrl);
      window.dispatchEvent(
        new CustomEvent("harbor:addons-changed", {
          detail: { id: addon.manifest.id, installed: true },
        }),
      );
      refetch();
      showToast("ok", t("Installed"), {
        id: addon.manifest.id,
        name: addon.manifest.name,
        logo: addon.manifest.logo ?? r.manifest?.logo ?? null,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : t("Install failed.");
      console.warn("[addons] install failed", e);
      showToast("error", msg);
    }
  };
  const onInstallUrl = async (rawUrl: string): Promise<string | null> => {
    try {
      const result = await installFromUrl(rawUrl);
      window.dispatchEvent(
        new CustomEvent("harbor:addons-changed", {
          detail: { id: result.addon.manifest.id, installed: true },
        }),
      );
      refetch();
      showToast(
        "ok",
        result.replaced
          ? t("Updated")
          : result.syncedToStremio
            ? t("Installed")
            : t("Installed locally"),
        {
          id: result.addon.manifest.id,
          name: result.addon.manifest.name,
          logo: result.addon.manifest.logo ?? null,
        },
      );
      return result.addon.manifest.id;
    } catch (e) {
      const msg = e instanceof Error ? e.message : t("Install failed.");
      console.warn("[addons] installFromUrl failed", e);
      showToast("error", msg);
      return null;
    }
  };
  const onUninstall = async (r: ResolvedAddon) => {
    const id = r.manifest?.id ?? r.curated?.id;
    if (!id) return;
    try {
      await uninstallAddon(id, r.transportUrl);
      window.dispatchEvent(
        new CustomEvent("harbor:addons-changed", {
          detail: { id, installed: false },
        }),
      );
      refetch();
      showToast("ok", t("Removed"), {
        id,
        name: r.manifest?.name ?? id,
        logo: r.manifest?.logo ?? null,
      });
    } catch (e) {
      console.warn("[addons] uninstall failed", e);
      showToast("error", t("Couldn't remove. Try again."));
    }
  };

  if (addonDetailId) {
    const local = byId.get(addonDetailId);
    return (
      <RemoteOrLocalDetail
        addonDetailId={addonDetailId}
        local={local}
        installedIds={installedIds}
        allAddons={allAddons}
        onOpen={openAddonDetail}
        onInstall={onInstall}
        onUninstall={onUninstall}
        onInstallUrl={onInstallUrl}
        showToast={showToast}
        onCancel={goBack}
        toast={toast}
      />
    );
  }

  return (
    <main ref={scrollRef} className="relative h-full overflow-y-auto [scrollbar-gutter:stable]">
      {tab === "discover" && <AddonsMosaicBackdrop />}
      <AgeGateModal
        open={ageGateOpen}
        onClose={() => setAgeGateOpen(false)}
        onPass={() => update({ showAdultAddons: true })}
      />
      <div className="px-gutter pt-24 lg:pt-28">
        <PageHeader
          title={t("Addons")}
          text={t("Curated for popularity and reliability. No paid placements. Install anything else by URL on the Browse tab.")}
          end={
            <button
              type="button"
              role="switch"
              aria-checked={settings.showAdultAddons}
              onClick={() => {
                if (settings.showAdultAddons) update({ showAdultAddons: false });
                else setAgeGateOpen(true);
              }}
              title={settings.showAdultAddons ? t("Hide adult addons") : t("Show adult addons")}
              className="btn btn-sm btn-quiet -mb-2 -me-4"
            >
              <span
                className={`flex h-4 w-4 items-center justify-center rounded-sm border ${
                  settings.showAdultAddons ? "border-ink bg-ink text-canvas" : "border-ink-subtle"
                }`}
              >
                {settings.showAdultAddons && <Check size={12} strokeWidth={3.2} />}
              </span>
              {t("Adult")}
            </button>
          }
        />
      </div>

      <div className="harbor-stuck-bar sticky top-20 z-20 mt-3 px-gutter py-3">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <nav className="flex flex-wrap items-center gap-2">
            {(["discover", "browse", "installed"] as Tab[]).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={() => {
                  setTab(id);
                  if (id === "browse") setCategoryFilter(null);
                }}
                className={`chip chip-quiet ${tab === id ? "chip-on" : ""}`}
              >
                {id === "discover" ? t("Discover") : id === "browse" ? t("Browse") : t("Installed")}
                {id === "installed" && <span className="font-normal opacity-80">{installedIds.size}</span>}
              </button>
            ))}
          </nav>
          <div className="flex min-w-[min(100%,460px)] flex-1 items-center gap-3">
            <div className="min-w-0 flex-1">
              <SearchField value={query} onChange={setQuery} placeholder={t("Search addons")} />
            </div>
            <div className="min-w-0 flex-[1.4]">
              <AddByUrlBar onSubmit={async (raw) => { setInstallModal({ kind: "install", url: raw }); }} compact />
            </div>
            {tab === "browse" && (
              <button type="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((v) => !v)} className="btn btn-sm btn-quiet">
                <SlidersHorizontal size={16} strokeWidth={2} />
                {filtersOpen ? t("Hide") : t("Filters")}
              </button>
            )}
          </div>
        </div>
        {tab === "browse" && filtersOpen && (
          <div className="mt-3 flex items-center gap-3">
            <div className="flex shrink-0 items-center gap-2">
              {BROWSE_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={browseMode === m.id}
                  onClick={() => setBrowseMode(m.id)}
                  title={t(m.sub)}
                  className={`chip chip-quiet ${browseMode === m.id ? "chip-on" : ""}`}
                >
                  <m.Icon size={16} strokeWidth={2.2} />
                  {t(m.label)}
                </button>
              ))}
            </div>
            <span aria-hidden className="h-6 w-px shrink-0 bg-edge" />
            <div ref={categoriesRef} onWheel={wheelSideways} className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button type="button" aria-pressed={categoryFilter == null} onClick={() => setCategoryFilter(null)} className={`chip ${categoryFilter == null ? "chip-on" : ""}`}>
                {t("All")}
              </button>
              {saCategories
                .filter((c) => settings.showAdultAddons || c.slug !== "nsfw")
                .map((c) => (
                  <button
                    key={c.slug}
                    type="button"
                    aria-pressed={categoryFilter === c.slug}
                    onClick={() => setCategoryFilter(c.slug)}
                    className={`chip ${categoryFilter === c.slug ? "chip-on" : ""}`}
                  >
                    {t(c.name)}
                  </button>
                ))}
            </div>
          </div>
        )}
      </div>

      <div className="relative px-gutter pb-24 pt-8">
        {loading && allAddons.length === 0 ? (
          <div className="flex h-full items-center justify-center py-24">
            <HarborLoader size="lg" caption={t("Loading the catalog")} keyed />
          </div>
        ) : tab === "discover" ? (
          <DiscoverPane
            hero={hero}
            rails={railsData}
            installedIds={installedIds}
            onOpen={openAddonDetail}
            onInstall={onInstall}
            onUninstall={onUninstall}
            onCategorySelect={goToCategory}
            authKey={authKey}
            onRefetch={refetch}
          />
        ) : tab === "browse" ? (
          <BrowsePane
            mode={browseMode}
            category={trimmedQuery ? null : categoryFilter}
            search={trimmedQuery || null}
            allowAdult={settings.showAdultAddons}
            installedIds={installedIds}
            onOpen={openAddonDetail}
            onRefetch={refetch}
          />
        ) : (
          <InstalledPane
            installed={installed}
            search={trimmedQuery || null}
            onOpen={openAddonDetail}
            onUninstall={onUninstall}
            onReorder={() => setReorderOpen(true)}
            onManage={(r) => {
              const id = r.manifest?.id ?? r.curated?.id;
              if (!id) return;
              setInstallModal({
                kind: "manage",
                existing: {
                  id,
                  name: r.manifest?.name ?? id,
                  logo: r.manifest?.logo ?? null,
                  transportUrl: r.transportUrl,
                },
              });
            }}
          />
        )}
      </div>
      <Toaster toast={toast} />
      {installModal && (
        <AddonInstallModal
          mode={installModal}
          onClose={() => setInstallModal(null)}
          onInstall={async (rawUrl, opts) => {
            try {
              const result = await installFromUrl(rawUrl, opts);
              window.dispatchEvent(
                new CustomEvent("harbor:addons-changed", {
                  detail: { id: result.addon.manifest.id, installed: true },
                }),
              );
              refetch();
              showToast(
                "ok",
                result.replaced ? t("Updated") : result.syncedToStremio ? t("Installed") : t("Installed locally"),
                {
                  id: result.addon.manifest.id,
                  name: result.addon.manifest.name,
                  logo: result.addon.manifest.logo ?? null,
                },
              );
              return { replaced: result.replaced, addon: result.addon };
            } catch (e) {
              const msg = e instanceof Error ? e.message : t("Install failed.");
              showToast("error", msg);
              return null;
            }
          }}
        />
      )}
      {reorderOpen && (
        <OrganizeAddonsPage
          authKey={authKey}
          onClose={() => setReorderOpen(false)}
          onSaved={(scope) => {
            setReorderOpen(false);
            window.dispatchEvent(
              new CustomEvent("harbor:addons-changed", { detail: { reordered: true } }),
            );
            showToast(
              "ok",
              scope === "cloud"
                ? t("Addon order synced to your Stremio account")
                : t("Addon order saved on this device"),
            );
          }}
        />
      )}
    </main>
  );
}

function RemoteOrLocalDetail({
  addonDetailId,
  local,
  installedIds,
  allAddons,
  onOpen,
  onInstall,
  onUninstall,
  onInstallUrl,
  showToast,
  onCancel,
  toast,
}: {
  addonDetailId: string;
  local: ResolvedAddon | undefined;
  installedIds: Set<string>;
  allAddons: ResolvedAddon[];
  onOpen: (id: string) => void;
  onInstall: (r: ResolvedAddon) => Promise<void>;
  onUninstall: (r: ResolvedAddon) => Promise<void>;
  onInstallUrl: (rawUrl: string) => Promise<string | null>;
  showToast: (kind: "ok" | "error", text: string) => void;
  onCancel: () => void;
  toast: ToastInfo | null;
}) {
  const [remote, setRemote] = useState<ResolvedAddon | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (local) return;
    let cancelled = false;
    setRemote(null);
    setFailed(false);
    (async () => {
      const { communityFor, ensureCommunityIndex } = await import(
        "@/lib/providers/stremio-addons-index"
      );
      await ensureCommunityIndex().catch(() => undefined);
      const community = communityFor(addonDetailId);
      if (!community) {
        if (!cancelled) setFailed(true);
        return;
      }
      const { getAddon } = await import("@/lib/providers/stremio-addons");
      try {
        const d = await getAddon(community.slug);
        if (cancelled) return;
        const synthetic: ResolvedAddon = {
          manifest: d.manifest as ResolvedAddon["manifest"],
          transportUrl: d.manifestUrl,
          source: "community",
          installed: installedIds.has(addonDetailId),
        };
        setRemote(synthetic);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [addonDetailId, local, installedIds]);

  useEffect(() => {
    if (!local && failed) onCancel();
  }, [local, failed, onCancel]);

  const resolved = local ?? remote;
  const recs = useMemo(() => {
    if (!resolved) return { related: [] as ResolvedAddon[], recommended: [] as ResolvedAddon[] };
    const related = relatedAddons(resolved, allAddons, 8);
    const exclude = new Set(
      related.map((r) => r.manifest?.id ?? r.curated?.id ?? r.transportUrl),
    );
    exclude.add(addonDetailId);
    const recommended = recommendedAddons(resolved, allAddons, installedIds, exclude, 8);
    return { related, recommended };
  }, [resolved, allAddons, installedIds, addonDetailId]);
  if (!resolved) {
    return (
      <main className="flex h-full items-center justify-center bg-canvas">
        <HarborLoader />
      </main>
    );
  }
  return (
    <>
      <AddonDetail
        resolved={resolved}
        related={recs.related}
        recommended={recs.recommended}
        installedIds={installedIds}
        onOpen={onOpen}
        onInstall={() => onInstall(resolved)}
        onInstallAddon={onInstall}
        onUninstall={() => onUninstall(resolved)}
        onInstallUrl={onInstallUrl}
        showToast={showToast}
      />
      <Toaster toast={toast} />
    </>
  );
}
