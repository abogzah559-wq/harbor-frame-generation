import { Clapperboard, Filter, SearchX, Unplug, type LucideIcon } from "lucide-react";
import type { Meta } from "@/lib/cinemeta";
import type { Rejection } from "@/lib/streams/trust";
import { groupRejections } from "./picker-utils";
import { t } from "@/lib/i18n";

export function EmptyState({
  icon: Icon = Unplug,
  title,
  message,
  note,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  message: string;
  note?: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="empty-state">
      <Icon />
      <h2>{t(title)}</h2>
      <p>{t(message)}</p>
      {action && (
        <button type="button" onClick={action.onClick} className="btn btn-primary mt-3">
          {t(action.label)}
        </button>
      )}
      {note && <p className="!text-body text-ink-subtle">{note}</p>}
    </div>
  );
}

export function NoSourcesState({
  addonCount,
  streamIds,
  isAnime,
}: {
  addonCount: number;
  streamIds: string[];
  isAnime: boolean;
}) {
  const isWeb = typeof window !== "undefined" && !("__TAURI_INTERNALS__" in window);
  const tip = isAnime
    ? "Anime sources are usually richer through Torrentio's anime config or AIOStreams. Make sure one is installed in Stremio."
    : isWeb
      ? "On the web, Harbor can only reach addons that allow browser access (Torrentio, TorBox, Cinemeta). For unreleased titles, no source typically exists yet."
      : "Try signing in to Stremio so Harbor can use your addon collection. Older or foreign titles often need Torrentio + a debrid addon to find anything.";
  return (
    <div className="empty-state">
      <SearchX />
      <h2>
        {addonCount > 0 ? t("Harbor asked {n} addons and got nothing back", { n: addonCount }) : t("No source returned a stream")}
      </h2>
      <p>{t(tip)}</p>
      <p className="!text-body text-ink-subtle">
        {t("Tried IDs")}: <bdi className="font-mono">{streamIds.slice(0, 3).join(" · ")}</bdi>
        {streamIds.length > 3 ? ` · ${t("+{n} more", { n: streamIds.length - 3 })}` : ""}
      </p>
    </div>
  );
}

export function FilteredOutState({
  rawCount,
  rejected,
  strictMode,
  onSearchWider,
}: {
  rawCount: number;
  rejected: Rejection[];
  strictMode: boolean;
  onSearchWider: () => void;
}) {
  const groups = groupRejections(rejected);
  return (
    <div className="empty-state">
      <Filter />
      <h2>{t("Strict filters dropped everything")}</h2>
      <p>
        {t("Harbor blocks suspicious files and mismatched releases by default. For older shows and unusual titles this is sometimes too tight.")}
      </p>
      {groups.length > 0 && (
        <ul className="flex flex-wrap justify-center gap-2 pt-1">
          {groups.slice(0, 4).map((g) => (
            <li key={g.label} className="rounded-full bg-elevated px-3 py-1 text-body font-medium text-ink-muted">
              {g.count} {g.label}
            </li>
          ))}
        </ul>
      )}
      {strictMode ? (
        <button type="button" onClick={onSearchWider} className="btn btn-lg btn-primary mt-3">
          {t("Search wider")}
        </button>
      ) : (
        <p className="!text-body text-ink-subtle">{t("Wide search · still empty")}</p>
      )}
      <p className="!text-body text-ink-subtle">
        {t("{n} sources", { n: rawCount })} · {t("none made it through")}
      </p>
    </div>
  );
}

export function TheatresEmptyState({
  meta,
  onShowAll,
  showingAll,
}: {
  meta: Meta;
  onShowAll?: () => void;
  showingAll?: boolean;
}) {
  return (
    <div className="empty-state">
      <Clapperboard />
      <h2>
        {t("Not out yet")}: <span data-no-translate>{meta.name}</span>
      </h2>
      <p>
        {t("No clean release has surfaced yet. This may be too new. Harbor's filters dropped everything that came back as wrong-movie noise.")}
      </p>
      {onShowAll && !showingAll && (
        <button type="button" onClick={onShowAll} className="btn btn-glass mt-3">
          {t("Show everything anyway")}
        </button>
      )}
      {showingAll && <p className="!text-body text-ink-subtle">{t("Filters off · still empty")}</p>}
    </div>
  );
}
