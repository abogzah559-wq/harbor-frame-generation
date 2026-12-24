import { Check, ExternalLink, Link2, Loader2, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { useSettings } from "@/lib/settings";
import { buildStremboxdConfig } from "@/lib/stremboxd/settings-helper";
import {
  resolveLetterboxdListPublic,
  validateStremboxdConfig,
  type ManifestValidation,
} from "@/lib/stremboxd/client";
import { invalidateLetterboxdCache } from "@/lib/stremboxd/cache";
import { openUrl } from "@/lib/window";
import { useT, t as uiText } from "@/lib/i18n";
import { Section, ToggleRow } from "./shared";
import type { LetterboxdSettings } from "@/lib/settings/types";
import { errorText } from "@/lib/i18n/errors";

type CatalogOption = { id: string; label: string };

const CATALOG_OPTIONS: CatalogOption[] = [
  { id: "letterboxd-watchlist", label: "Watchlist" },
  { id: "letterboxd-liked", label: "Liked Films" },
  { id: "letterboxd-popular", label: "Popular This Week" },
  { id: "letterboxd-top250", label: "Top 250" },
];

export function LetterboxdPanel() {
  const t = useT();
  const { settings, update } = useSettings();
  const lb = settings.letterboxd;

  const [username, setUsername] = useState(lb.username);
  const [busy, setBusy] = useState(false);
  const [verify, setVerify] = useState<ManifestValidation | null>(null);
  const [listUrl, setListUrl] = useState("");
  const [listBusy, setListBusy] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const syncConfig = (patch: Partial<LetterboxdSettings>) => {
    const next = { ...lb, ...patch };
    update({ letterboxd: { ...next, encodedConfig: buildStremboxdConfig(next) } });
  };

  const toggleCatalog = (id: string, on: boolean) => {
    const selected = on
      ? [...lb.selectedCatalogs, id]
      : lb.selectedCatalogs.filter((c) => c !== id);
    syncConfig({ selectedCatalogs: selected });
    setVerify(null);
  };

  const handleVerify = async () => {
    setBusy(true);
    setVerify(null);
    const config = buildStremboxdConfig({ ...lb, username, selectedCatalogs: lb.selectedCatalogs });
    const result = await validateStremboxdConfig(config, username.trim().length > 0);
    setVerify(result);
    if (result.ok) {
      update({
        letterboxd: {
          ...lb,
          enabled: true,
          username: username.trim(),
          encodedConfig: config,
        },
      });
      invalidateLetterboxdCache();
    }
    setBusy(false);
  };

  const handleAddList = async () => {
    const url = listUrl.trim();
    if (!url) return;
    setListBusy(true);
    setListError(null);
    try {
      const ref = await resolveLetterboxdListPublic(url);
      const catalogId = `letterboxd-list-${ref.id}`;
      const next = {
        ...lb,
        listRefs: [...lb.listRefs.filter((r) => r.id !== ref.id), { id: ref.id, name: ref.name, owner: ref.owner, filmCount: ref.filmCount }],
        selectedCatalogs: lb.selectedCatalogs.includes(catalogId)
          ? lb.selectedCatalogs
          : [...lb.selectedCatalogs, catalogId],
      };
      update({ letterboxd: { ...next, encodedConfig: buildStremboxdConfig(next) } });
      setListUrl("");
      invalidateLetterboxdCache();
    } catch {
      setListError(t("Could not resolve that Letterboxd list URL."));
    }
    setListBusy(false);
  };

  const removeList = (id: string) => {
    const catalogId = `letterboxd-list-${id}`;
    const next = {
      ...lb,
      listRefs: lb.listRefs.filter((r) => r.id !== id),
      selectedCatalogs: lb.selectedCatalogs.filter((c) => c !== catalogId),
    };
    update({ letterboxd: { ...next, encodedConfig: buildStremboxdConfig(next) } });
    invalidateLetterboxdCache();
  };

  return (
    <>
      <Section untitled title={t("Letterboxd")}>
        <ToggleRow
          label={t("Enable Letterboxd integration")}
          sub={t("Shows your Letterboxd catalogs on the home page and Letterboxd reviews on film pages.")}
          value={lb.enabled}
          onChange={(on) => update({ letterboxd: { ...lb, enabled: on } })}
        />

        {lb.enabled && (
          <>
            <div className="flex flex-col gap-2.5">
              <label className="text-label font-semibold text-ink-muted">
                {t("Letterboxd username")}
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  setVerify(null);
                }}
                placeholder={uiText("e.g. karsten_runquist")}
                spellCheck={false}
                autoComplete="off"
                className="field"
              />
              <p className="text-body text-ink-muted">
                {t("Your username is enough for your watchlist, liked films, popular and Top 250. Harbor never asks for your password.")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleVerify}
                disabled={busy || username.trim().length === 0}
                className="btn btn-primary"
              >
                {busy ? <Loader2 size={15} className="animate-spin" /> : <Link2 size={15} strokeWidth={2.2} />}
                {t("Connect / Verify")}
              </button>
              <button
                onClick={() => openUrl("https://stremboxd.com/configure")}
                className="btn"
              >
                {t("About Stremboxd")}
                <ExternalLink size={13} strokeWidth={2.2} />
              </button>
            </div>

            {verify && (
              <div
                className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-body ${
                  verify.ok
                    ? "border-emerald-400/30 bg-emerald-400/5 text-emerald-200"
                    : "border-red-400/30 bg-red-400/5 text-red-200"
                }`}
              >
                {verify.ok ? (
                  <>
                    <Check size={15} strokeWidth={2.4} />
                    {t("Connected — {n} catalogs available", { n: verify.catalogs })}
                  </>
                ) : (
                  <>
                    <X size={15} strokeWidth={2.4} />
                    {errorText(verify.message)}
                  </>
                )}
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              <label className="text-label font-semibold text-ink-muted">
                {t("Catalogs to show")}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {CATALOG_OPTIONS.map((opt) => {
                  const selected = lb.selectedCatalogs.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      onClick={() => toggleCatalog(opt.id, !selected)}
                      className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-start text-body transition-colors ${
                        selected ? "border-ink bg-ink/5 text-ink" : "border-edge-soft text-ink-muted hover:border-edge"
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                          selected ? "border-ink bg-ink text-canvas" : "border-edge"
                        }`}
                      >
                        {selected && <Check size={13} strokeWidth={3} />}
                      </span>
                      {t(opt.label)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <label className="text-label font-semibold text-ink-muted">
                {t("Custom lists")}
              </label>
              {lb.listRefs.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  {lb.listRefs.map((ref) => (
                    <div
                      key={ref.id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-surface px-5 py-2.5"
                    >
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate text-label font-medium text-ink">{ref.name}</span>
                        <span className="text-body text-ink-muted">
                          {ref.owner ? `${ref.owner} · ` : ""}
                          {ref.filmCount != null ? t("{n} films", { n: ref.filmCount }) : ""}
                        </span>
                      </div>
                      <button
                        onClick={() => removeList(ref.id)}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-subtle transition-colors hover:bg-red-400/10 hover:text-red-300"
                        aria-label={t("Remove list")}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={listUrl}
                  onChange={(e) => setListUrl(e.target.value)}
                  placeholder={t("letterboxd.com/username/list/slug")}
                  spellCheck={false}
                  autoComplete="off"
                  className="field min-w-0 flex-1"
                />
                <button
                  onClick={handleAddList}
                  disabled={listBusy || listUrl.trim().length === 0}
                  className="btn"
                >
                  {listBusy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                  {t("Add")}
                </button>
              </div>
              {listError && <p className="text-body text-red-300">{listError}</p>}
            </div>

            <ToggleRow
              label={t("Show my rating on movie posters")}
              sub={t("Overlays your Letterboxd rating on catalog posters (when available).")}
              value={lb.showRatingsOnPosters}
              onChange={(on) => syncConfig({ showRatingsOnPosters: on })}
            />

            <ToggleRow
              label={t("Blur reviews by default")}
              sub={t("Reviews on film pages are blurred until you reveal them.")}
              value={!!settings.blurComments}
              onChange={(on) => update({ blurComments: on })}
            />

            {lb.hiddenCatalogs.length > 0 && (
              <div className="flex flex-col gap-2">
                <label className="text-label font-semibold text-ink-muted">
                  {t("Hidden catalogs")}
                </label>
                <div className="flex flex-wrap gap-2">
                  {lb.hiddenCatalogs.map((id) => {
                    const opt = CATALOG_OPTIONS.find((o) => o.id === id);
                    const listRef = lb.listRefs.find((r) => `letterboxd-list-${r.id}` === id);
                    const label = opt?.label ?? listRef?.name ?? id;
                    return (
                      <button
                        key={id}
                        onClick={() => update({ letterboxd: { ...lb, hiddenCatalogs: lb.hiddenCatalogs.filter((h) => h !== id) } })}
                        className="btn btn-sm"
                      >
                        {t(label)}
                        <span className="text-label text-accent">{t("Show")}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </Section>
    </>
  );
}
