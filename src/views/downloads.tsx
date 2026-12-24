import { useMemo, type ReactNode } from "react";
import { Check, Download as DownloadIcon, FolderOpen, Pause, Play, Trash2, X } from "lucide-react";
import { FitText } from "@/components/fit-text";
import { PageHeader } from "@/components/page-header";
import { Poster, usePosterChain } from "@/components/poster";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { DownloadDirBar } from "./downloads/download-dir-bar";
import {
  cancelDownload,
  pauseDownload,
  removeDownload,
  resumeDownload,
  revealDownload,
  useDownloads,
  type DownloadItem,
} from "@/lib/download/downloads-store";
import { useDownloadName } from "@/lib/download/use-download-name";
import { t } from "@/lib/i18n";
import { errorText } from "@/lib/i18n/errors";
import { isolate } from "@/lib/isolate";

function fmtBytes(n: number | null): string {
  if (n == null || n <= 0) return "";
  if (n >= 1024 ** 3) return isolate(`${(n / 1024 ** 3).toFixed(2)} GB`);
  if (n >= 1024 ** 2) return isolate(`${(n / 1024 ** 2).toFixed(0)} MB`);
  return isolate(`${(n / 1024).toFixed(0)} KB`);
}

function fmtSpeed(bps: number): string {
  if (bps <= 0) return "";
  if (bps >= 1024 ** 2) return isolate(`${(bps / 1024 ** 2).toFixed(1)} MB/s`);
  return isolate(`${(bps / 1024).toFixed(0)} KB/s`);
}

function fmtEta(d: DownloadItem): string {
  if (d.bytesPerSec <= 0 || d.totalBytes == null) return "";
  const remain = d.totalBytes - d.receivedBytes;
  if (remain <= 0) return "";
  const secs = remain / d.bytesPerSec;
  if (secs >= 3600) return t("{h}h left", { h: Math.round(secs / 3600) });
  if (secs >= 60) return t("{m}m left", { m: Math.round(secs / 60) });
  return t("{s}s left", { s: Math.round(secs) });
}

type DownloadGroup =
  | { kind: "movie"; item: DownloadItem }
  | { kind: "show"; metaId: string; title: string; poster: string | null; items: DownloadItem[] };

function statusRank(s: DownloadItem["status"]): number {
  return s === "downloading" ? 0 : s === "error" ? 1 : s === "done" ? 2 : 3;
}

function buildGroups(items: DownloadItem[]): DownloadGroup[] {
  const shows = new Map<string, DownloadItem[]>();
  const movies: DownloadItem[] = [];
  for (const d of items) {
    if (d.season != null) {
      const arr = shows.get(d.metaId);
      if (arr) arr.push(d);
      else shows.set(d.metaId, [d]);
    } else {
      movies.push(d);
    }
  }
  const groups: DownloadGroup[] = movies.map((item) => ({ kind: "movie", item }));
  for (const [metaId, arr] of shows) {
    groups.push({ kind: "show", metaId, title: arr[0].title, poster: arr[0].poster, items: arr });
  }
  const keyOf = (g: DownloadGroup) => {
    const its = g.kind === "movie" ? [g.item] : g.items;
    return {
      best: Math.min(...its.map((d) => statusRank(d.status))),
      recent: Math.max(...its.map((d) => d.startedAt)),
    };
  };
  return groups.sort((a, b) => {
    const ka = keyOf(a);
    const kb = keyOf(b);
    return ka.best - kb.best || kb.recent - ka.recent;
  });
}

export function DownloadsView() {
  const items = useDownloads();
  const active = items.filter((d) => d.status === "downloading").length;
  const savedBytes = items.reduce(
    (sum, d) => (d.status === "done" ? sum + (d.totalBytes ?? d.receivedBytes) : sum),
    0,
  );
  const groups = useMemo(() => buildGroups(items), [items]);

  return (
    <main className="flex-1 overflow-y-auto bg-canvas px-gutter pb-24 pt-24 lg:pt-28">
      <div>
        <div className="mb-8">
          <PageHeader
            title={t("Downloads")}
            text={
              items.length === 0
                ? t("Saved movies and episodes for offline watching")
                : [
                    t("{n} items", { n: items.length }),
                    active > 0 ? t("{count} downloading", { count: active }) : null,
                    savedBytes > 0 ? t("{size} saved", { size: fmtBytes(savedBytes) }) : null,
                  ]
                    .filter(Boolean)
                    .join("  ·  ")
            }
          />
        </div>

        <DownloadDirBar />

        {items.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="grid items-start gap-3 [@media(min-width:1500px)]:grid-cols-2">
            {groups.map((g) =>
              g.kind === "movie" ? (
                <ul key={g.item.id} className="contents">
                  <DownloadRow d={g.item} />
                </ul>
              ) : (
                <ShowGroup key={g.metaId} group={g} />
              ),
            )}
          </div>
        )}
      </div>
    </main>
  );
}

function EmptyState() {
  return (
    <div className="empty-state">
      <DownloadIcon />
      <h2>{t("No downloads yet")}</h2>
      <p>
        {t("Open any movie or show, hover an episode, and click the download icon. Pick the exact source you want and it saves here for offline watching.")}
      </p>
    </div>
  );
}

function ShowGroup({ group }: { group: Extract<DownloadGroup, { kind: "show" }> }) {
  const { settings } = useSettings();
  const name = useDownloadName(group.items[0]);
  const poster = usePosterChain(settings.rpdbKey, group.metaId, group.poster ?? undefined, "series");
  const episodes = useMemo(
    () =>
      [...group.items].sort(
        (a, b) => (a.season ?? 0) - (b.season ?? 0) || (a.episode ?? 0) - (b.episode ?? 0),
      ),
    [group.items],
  );
  const totalBytes = episodes.reduce(
    (sum, d) => (d.status === "done" ? sum + (d.totalBytes ?? d.receivedBytes) : sum),
    0,
  );
  return (
    <div className="overflow-hidden rounded-lg border border-edge-soft bg-surface">
      <div className="flex items-center gap-3 px-3 py-2.5">
        <div className="h-[52px] w-[36px] shrink-0 overflow-hidden rounded-md">
          <Poster src={poster.src} onError={poster.onError} seed={group.metaId} ratio="portrait" />
        </div>
        <div className="flex min-w-0 flex-col">
          <FitText lines={2} data-no-translate className="text-label font-semibold text-ink">{name}</FitText>
          <span className="text-body text-ink-muted">
            {t("{n} episodes", { n: episodes.length })}
            {totalBytes > 0 ? `  ·  ${fmtBytes(totalBytes)}` : ""}
          </span>
        </div>
      </div>
      <ul className="flex flex-col gap-1.5 border-t border-edge-soft/50 px-2 pb-2 pt-2">
        {episodes.map((d) => (
          <DownloadRow key={d.id} d={d} compact />
        ))}
      </ul>
    </div>
  );
}

function DownloadRow({ d, compact = false }: { d: DownloadItem; compact?: boolean }) {
  const { openPlayer } = useView();
  const { settings } = useSettings();
  const name = useDownloadName(d);
  const poster = usePosterChain(
    settings.rpdbKey,
    d.metaId,
    d.poster ?? undefined,
    d.season != null ? "series" : "movie",
  );
  const pct = Math.round(d.ratio * 100);
  const playLocal = () =>
    openPlayer({
      meta: {
        id: d.metaId,
        type: d.season != null ? "series" : "movie",
        name: d.title,
        poster: d.poster ?? undefined,
      },
      url: d.path,
      title: d.title,
      subtitle: d.subtitle ?? undefined,
      notWebReady: true,
      episode:
        d.season != null && d.episode != null
          ? { season: d.season, episode: d.episode }
          : undefined,
    });
  return (
    <li className="group flex items-center gap-4 rounded-lg border border-edge-soft bg-elevated p-3 transition-colors hover:bg-raised">
      <div
        className={`${compact ? "h-[44px] w-[30px]" : "h-[68px] w-[46px]"} shrink-0 overflow-hidden rounded-lg`}
      >
        <Poster src={poster.src} onError={poster.onError} seed={d.metaId} ratio="portrait" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <FitText lines={2} data-no-translate className="text-field font-semibold text-ink">
            {compact ? (d.subtitle ?? name) : name}
          </FitText>
          {!compact && d.subtitle && (
            <FitText dir="rtl" data-no-translate className="text-body text-ink-subtle">{d.subtitle}</FitText>
          )}
        </div>
        {d.status === "downloading" || d.status === "paused" ? (
          <>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink/10">
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out"
                style={{ width: `${Math.max(2, pct)}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center gap-x-2 text-caption tabular-nums text-ink-muted">
              {d.status === "paused" ? (
                <span className="text-amber-300">{t("Paused")}</span>
              ) : (
                <>
                  <span>{pct}%</span>
                  {d.totalBytes != null && (
                    <span className="text-ink-subtle">
                      {fmtBytes(d.receivedBytes)} / {fmtBytes(d.totalBytes)}
                    </span>
                  )}
                  {fmtSpeed(d.bytesPerSec) && <span>· {fmtSpeed(d.bytesPerSec)}</span>}
                  {fmtEta(d) && <span className="text-ink-subtle">· {fmtEta(d)}</span>}
                </>
              )}
            </div>
          </>
        ) : (
          <span className="flex items-center gap-1.5 text-body">
            {d.status === "done" && (
              <>
                <Check size={13} className="text-accent" strokeWidth={2.6} />
                <span className="text-ink-muted">
                  {t("Saved")}{d.streamLabel ? ` · ${isolate(d.streamLabel)}` : ""}
                  {d.totalBytes ? ` · ${fmtBytes(d.totalBytes)}` : ""}
                </span>
              </>
            )}
            {d.status === "error" && <span className="text-danger">{t("Failed: {reason}", { reason: errorText(d.error) })}</span>}
            {d.status === "canceled" && <span className="text-ink-subtle">{t("Canceled")}</span>}
            {d.status === "interrupted" && (
              <span className="text-amber-300">{t("Interrupted: re-download to finish")}</span>
            )}
          </span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {d.status === "downloading" && (
          <>
            <RowBtn label={t("Pause download")} onClick={() => pauseDownload(d.id)}>
              <Pause size={16} strokeWidth={2.2} />
            </RowBtn>
            <RowBtn label={t("Cancel download")} onClick={() => cancelDownload(d.id)}>
              <X size={16} strokeWidth={2.2} />
            </RowBtn>
          </>
        )}
        {d.status === "paused" && (
          <>
            <RowBtn label={t("Resume download")} onClick={() => void resumeDownload(d.id)}>
              <Play size={16} strokeWidth={2.2} />
            </RowBtn>
            <RowBtn label={t("Cancel download")} onClick={() => cancelDownload(d.id)}>
              <X size={16} strokeWidth={2.2} />
            </RowBtn>
          </>
        )}
        {d.status === "done" && (
          <>
            <RowBtn label={t("Play")} onClick={playLocal}>
              <Play size={16} strokeWidth={2.2} fill="currentColor" />
            </RowBtn>
            <RowBtn label={t("Show in folder")} onClick={() => void revealDownload(d.id)}>
              <FolderOpen size={16} strokeWidth={2} />
            </RowBtn>
            <RowBtn label={t("Delete download and file")} onClick={() => removeDownload(d.id)}>
              <Trash2 size={16} strokeWidth={2} />
            </RowBtn>
          </>
        )}
        {(d.status === "canceled" || d.status === "error" || d.status === "interrupted") && (
          <RowBtn label={t("Delete download and file")} onClick={() => removeDownload(d.id)}>
            <Trash2 size={16} strokeWidth={2} />
          </RowBtn>
        )}
      </div>
    </li>
  );
}

function RowBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex h-10 w-10 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-ink/10 hover:text-ink"
    >
      {children}
    </button>
  );
}
