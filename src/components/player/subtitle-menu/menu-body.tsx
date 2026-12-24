import { Check, FolderOpen, Languages, Loader2, Search as SearchIcon, SlidersHorizontal, Sparkles, Timer } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Flag } from "@/components/flag";
import type { TrackInfo } from "@/lib/player/bridge";
import { markImportedSub } from "@/lib/player/imported-subs";
import { useT } from "@/lib/i18n";
import { trackLanguage } from "@/lib/i18n/format";
import { openSyncBar } from "@/lib/player/sub-sync";
import { subsStateText } from "@/components/player/arabic-subs-badge";
import { hasArabicLetters } from "@/lib/subtitles/ai/lines";
import { arabicOnItsWay, sendSubsSignal, useSubsState } from "@/lib/subtitles/ai/state";
import { isArabicTrack } from "@/lib/subtitles/ai/tracks";
import { MenuHeader, PickMark } from "../transport/menu-parts";
import { Tooltip } from "../transport/tooltip";
import { SearchSection } from "./search-section";
import { VariantRow } from "./variant-row";
import type { SubtitleMenuProps } from "./types";
import { groupByLang, isVeryNewRelease } from "./utils";
import { FitText } from "@/components/fit-text";

type SourceFilter = "all" | "embedded" | "external";
const ALL_LANGS = "__all__";

export function MenuBody(props: SubtitleMenuProps & { onClose: () => void }) {
  const tr = useT();
  const { tracks, selectedId, onSelect, onClose, delaySec, metaReleaseDate, onOpenStyleBar } = props;
  const groups = useMemo(() => groupByLang(tracks), [tracks]);
  const [searchSettled, setSearchSettled] = useState(false);
  const [activeLang, setActiveLang] = useState<string | null>(null);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [hideHI, setHideHI] = useState(false);
  const [forcedOnly, setForcedOnly] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [justImported, setJustImported] = useState<string | null>(null);

  useEffect(() => {
    if (tracks.length > 0) return;
    setSearchSettled(false);
    const timer = setTimeout(() => setSearchSettled(true), 9000);
    return () => clearTimeout(timer);
  }, [tracks.length]);

  useEffect(() => {
    if (groups.length === 0) {
      setActiveLang(null);
      return;
    }
    if (activeLang === ALL_LANGS) return;
    if (!activeLang || !groups.some((g) => g.langKey === activeLang)) {
      const sel = groups.find((g) => g.variants.some((v) => v.id === selectedId));
      setActiveLang(sel?.langKey ?? groups[0].langKey);
    }
  }, [groups, activeLang, selectedId]);

  const veryNewMovie = useMemo(() => isVeryNewRelease(metaReleaseDate), [metaReleaseDate]);
  const allLangs = activeLang === ALL_LANGS;
  const activeGroup = useMemo(
    () => groups.find((g) => g.langKey === activeLang) ?? null,
    [groups, activeLang],
  );
  const inLanguage = allLangs ? tracks : (activeGroup?.variants ?? []);
  const totalEmbedded = inLanguage.filter((t) => !t.external).length;
  const totalExternal = inLanguage.filter((t) => t.external).length;
  // A language that has nothing from the chosen source shows what it has.
  const source = (sourceFilter === "embedded" ? totalEmbedded : totalExternal) > 0 ? sourceFilter : "all";
  const visibleVariants = useMemo(() => {
    const list = allLangs ? tracks : (activeGroup?.variants ?? []);
    return list.filter((t) => {
      if (source === "embedded" && t.external) return false;
      if (source === "external" && !t.external) return false;
      if (hideHI && t.hearingImpaired) return false;
      if (forcedOnly && !t.forced) return false;
      return true;
    });
  }, [allLangs, tracks, activeGroup, source, hideHI, forcedOnly]);

  const { phase } = useSubsState();
  const offSelected = selectedId == null && !arabicOnItsWay(phase);
  // Nothing is shown while Arabic is prepared, or tried again after a failure: "off" stops that too.
  const nothingToStop = selectedId == null && phase === "idle";
  const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
  const [localError, setLocalError] = useState<string | null>(null);
  const delayNonZero = delaySec !== 0;

  const loadLocal = async () => {
    setLocalError(null);
    try {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const path = await open({
        multiple: false,
        filters: [{ name: "Subtitles", extensions: ["srt", "ass", "ssa", "vtt", "sub"] }],
      });
      if (typeof path !== "string") return;
      const name = path.split(/[\\\/]/).pop() || tr("Local subtitle");
      const ok = await props.onAddSubtitle(path, undefined, name);
      if (ok === false) {
        setLocalError(tr("Couldn't load that subtitle file. Try another."));
        return;
      }
      markImportedSub(name);
      setActiveLang(ALL_LANGS);
      setJustImported(name);
      window.setTimeout(() => onClose(), 1700);
    } catch (e) {
      console.warn("[subtitles] local load failed", e);
      setLocalError(tr("Couldn't load that subtitle file. Try another."));
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden [--over-bar:initial]">
      {/* ── Header ── */}
      <MenuHeader title={tr("Subtitles")} count={tracks.length} onClose={onClose}>
        {/* ── Sync button → opens the floating player-level bar ── */}
        <Tooltip label={tr("Subtitle sync")} side="bottom" align="end">
          <button
            type="button"
            onClick={() => {
              openSyncBar();
              onClose();
            }}
            aria-label={tr("Subtitle sync")}
            className="btn btn-sm btn-icon btn-quiet relative"
          >
            <Timer size={18} strokeWidth={2} />
            {/* badge when delay is active */}
            {delayNonZero && (
              <span className="absolute end-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-accent" />
            )}
          </button>
        </Tooltip>

        {/* ── Style bar button ── */}
        {onOpenStyleBar && (
          <button
            type="button"
            onClick={() => {
              onOpenStyleBar();
              onClose();
            }}
            aria-label={tr("Subtitle appearance")}
            className="btn btn-sm btn-icon btn-quiet"
          >
            <SlidersHorizontal size={18} strokeWidth={2} />
          </button>
        )}
      </MenuHeader>

      <BackToArabic shown={tracks.find((t) => t.id === selectedId)} />

      {/* ── Body ── */}
      <div className="flex min-h-0 flex-1">
        {/* Language sidebar */}
        <aside className="flex w-[190px] shrink-0 flex-col gap-0.5 overflow-y-auto border-e border-edge-soft p-2">
          <button
            onClick={() => {
              onSelect(null);
              onClose();
            }}
            disabled={nothingToStop}
            className={`flex items-center min-h-10 gap-2.5 rounded-md px-3 py-1.5 text-start text-label font-semibold transition-colors ${
              offSelected
                ? "text-ink-subtle"
                : "bg-raised text-ink"
            }`}
          >
            <PickMark on={!offSelected} />
            {offSelected ? tr("Off") : tr("On")}
          </button>

          <AiTranslateButton disabled={tracks.length === 0} />

          {groups.length > 0 && (
            <div className="mb-1 mt-3 px-3 text-body font-semibold text-ink-muted">
              {tr("Languages")}
            </div>
          )}
          {groups.length > 1 && (
            <button
              onClick={() => setActiveLang(ALL_LANGS)}
              className={`flex items-center min-h-10 gap-2.5 rounded-md px-3 py-1.5 text-start text-label font-medium transition-colors ${
                allLangs
                  ? "bg-raised text-ink"
                  : "text-ink-muted hover:bg-raised/60 hover:text-ink"
              }`}
            >
              <Languages size={18} strokeWidth={2} className="shrink-0" />
              <span className="flex-1 truncate">{tr("All languages")}</span>
              <span className="text-body text-ink-muted">{tracks.length}</span>
            </button>
          )}
          {groups.map((g) => {
            const isActive = activeLang === g.langKey;
            const hasSelected = g.variants.some((v) => v.id === selectedId);
            return (
              <button
                key={g.langKey}
                onClick={() => setActiveLang(g.langKey)}
                className={`group flex items-center min-h-10 gap-2.5 rounded-md px-3 py-1.5 text-start text-label transition-colors ${
                  isActive
                    ? "bg-raised text-ink"
                    : "text-ink-muted hover:bg-raised/60 hover:text-ink"
                }`}
              >
                <Flag language={g.langDisplay} size="sm" showLabel={false} />
                <FitText className="flex-1 font-medium">{trackLanguage(g.langDisplay)}</FitText>
                {hasSelected && (
                  <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent" />
                )}
                <span className="text-body text-ink-muted">
                  {g.variants.length}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Track list section */}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col">
          {!searchOpen && tracks.length > 0 && (activeGroup || allLangs) && (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-edge-soft px-2 py-2">
              <Tab active={source === "all"} onClick={() => setSourceFilter("all")}>
                {tr("All")} <Count value={inLanguage.length} />
              </Tab>
              <Tab
                active={source === "embedded"}
                onClick={() => setSourceFilter("embedded")}
                disabled={totalEmbedded === 0}
              >
                {tr("Embedded")} <Count value={totalEmbedded} />
              </Tab>
              <Tab
                active={source === "external"}
                onClick={() => setSourceFilter("external")}
                disabled={totalExternal === 0}
              >
                {tr("External")} <Count value={totalExternal} />
              </Tab>
              <span className="ms-auto flex items-center gap-1">
                <ToggleChip
                  active={!hideHI}
                  onClick={() => setHideHI((v) => !v)}
                  label={tr("HI")}
                  hint={hideHI ? tr("Hidden") : tr("Shown")}
                />
                <ToggleChip
                  active={forcedOnly}
                  onClick={() => setForcedOnly((v) => !v)}
                  label={tr("Forced")}
                />
              </span>
            </div>
          )}

          {searchOpen ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <SearchSection {...props} />
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto">
              {justImported && <ImportBanner name={justImported} />}
              {tracks.length === 0 ? (
                <EmptyState searchSettled={searchSettled} veryNewMovie={veryNewMovie} />
              ) : visibleVariants.length === 0 ? (
                <p className="px-5 py-6 text-label text-ink-muted">
                  {tr("No tracks match these filters. Try toggling HI/SDH or Forced.")}
                </p>
              ) : (
                <div className="flex flex-col gap-0.5 p-2">
                  {visibleVariants.map((t) => (
                    <VariantRow
                      key={t.id}
                      track={t}
                      selected={t.id === selectedId}
                      onPick={() => {
                        onSelect(t.id);
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {localError && (
            <div className="shrink-0 border-t border-edge-soft bg-danger/10 px-3 py-1.5 text-caption text-danger">
              {localError}
            </div>
          )}

          <div className="flex shrink-0 items-stretch border-t border-edge-soft">
            <button
              onClick={() => setSearchOpen((v) => !v)}
              className="flex flex-1 items-center gap-2 h-12 px-4 text-start text-label font-semibold text-ink-muted transition-colors hover:bg-raised/60 hover:text-ink"
            >
              <SearchIcon size={16} strokeWidth={2} />
              {searchOpen ? tr("Hide search") : tr("Find more subtitles")}
            </button>
            {isTauri && (
              <Tooltip label={tr("Load a .srt or .ass from your computer")} align="end">
                <button
                  onClick={() => void loadLocal()}
                  className="flex h-full shrink-0 items-center gap-2 border-s border-edge-soft px-4 text-label font-semibold text-ink-muted transition-colors hover:bg-raised/60 hover:text-ink"
                >
                  <FolderOpen size={16} strokeWidth={2} />
                  {tr("Load file")}
                </button>
              </Tooltip>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

// ─── Helper components ────────────────────────────────────────────────────────

function Tab({
  active,
  onClick,
  disabled,
  children,
}: {
  active: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex h-9 items-center gap-1.5 rounded-full px-3 text-body font-semibold transition-colors disabled:text-ink-subtle ${
        active ? "bg-ink text-canvas" : "text-ink-muted hover:bg-raised/60 hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

function Count({ value }: { value: number }) {
  return <span className="font-normal tabular-nums">{value}</span>;
}

function ToggleChip({
  active,
  onClick,
  label,
  hint,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  hint?: string;
}) {
  return (
    <button
      onClick={onClick}
      title={hint}
      aria-pressed={active}
      className={`flex h-9 items-center gap-1.5 rounded-full px-3 text-body font-semibold transition-colors ${
        active ? "bg-raised text-ink" : "text-ink-muted hover:bg-raised/60 hover:text-ink"
      }`}
    >
      {active && <Check size={14} strokeWidth={2.6} aria-hidden />}
      {label}
    </button>
  );
}

function ImportBanner({ name }: { name: string }) {
  const tr = useT();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div
      className={`mx-2 mt-2 flex items-center gap-3 overflow-hidden rounded-xl border border-accent/35 bg-accent/10 px-3.5 py-2.5 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        shown ? "translate-y-0 scale-100 opacity-100" : "-translate-y-1 scale-[0.97] opacity-0"
      }`}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-canvas shadow-[0_0_18px_-2px_var(--color-accent)]">
        <Check size={16} strokeWidth={3} />
      </span>
      <div className="flex min-w-0 flex-col">
        <FitText className="text-label font-semibold text-ink">{name}</FitText>
        <span className="text-caption font-medium text-accent">{tr("Imported and now playing")}</span>
      </div>
      <Sparkles size={15} className="ms-auto shrink-0 text-accent" />
    </div>
  );
}

function EmptyState({ searchSettled, veryNewMovie }: { searchSettled: boolean; veryNewMovie: boolean }) {
  const tr = useT();
  if (!searchSettled) {
    return (
      <div className="flex items-center gap-2.5 px-5 py-6 text-label text-ink-muted">
        <Loader2 size={14} className="animate-spin text-ink-subtle" />
        {tr("Looking for subtitles…")}
      </div>
    );
  }
  if (veryNewMovie) {
    return (
      <div className="flex flex-col gap-1.5 px-5 py-6 text-label leading-snug text-ink-muted">
        <span className="text-label font-semibold text-ink">{tr("Movie's too new")}</span>
        <span>{tr("Subtitles haven't been published yet. Try search below or check back in a few days.")}</span>
      </div>
    );
  }
  return (
    <p className="px-5 py-6 text-label text-ink-muted">
      {tr("No subtitles found yet. Try the search at the bottom.")}
    </p>
  );
}

/** After the viewer turned subtitles off, or chose another one, for this title. */
function BackToArabic({ shown }: { shown: TrackInfo | undefined }) {
  const tr = useT();
  const { choice } = useSubsState();
  if (!choice || (shown && isArabicTrack(shown))) return null;
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-edge-soft bg-accent/10 px-4 py-2.5">
      <span className="text-label text-ink">
        {choice === "off" ? tr("You turned subtitles off for this title") : tr("You chose another subtitle for this title")}
      </span>
      <button type="button" onClick={() => sendSubsSignal({ type: "automatic" })} className="btn btn-sm btn-accent">
        <Languages size={16} strokeWidth={2} />
        {tr("Back to automatic Arabic")}
      </button>
    </div>
  );
}

/** Translates the subtitle being watched into Arabic, and says how it is going. */
function AiTranslateButton({ disabled }: { disabled: boolean }) {
  const tr = useT();
  const st = useSubsState();
  const working = arabicOnItsWay(st.phase);
  const label = working
    ? st.phase === "translating"
      ? tr("Translating {pct}%", { pct: Math.round(st.progress * 100) })
      : tr("Getting subtitle…")
    : st.phase === "ready"
      ? tr("Arabic ready")
      : tr("Translate to Arabic");
  const note = st.problem || st.phase === "images" || st.phase === "nothing" ? subsStateText(st, tr) : null;
  const usage = st.usage.total > 0 ? tr("Gemini used on this episode: {n} tokens", { n: st.usage.total.toLocaleString("en-US") }) : null;
  return (
    <div className="mt-1.5 flex flex-col gap-1">
      <button
        type="button"
        disabled={disabled || working || st.phase === "ready"}
        onClick={() => sendSubsSignal({ type: "translate" })}
        className="flex items-center min-h-10 gap-2.5 rounded-md bg-accent/15 px-3 py-1.5 text-start text-label font-semibold text-accent transition-colors hover:bg-accent/25 disabled:opacity-60"
      >
        {working ? (
          <Loader2 size={18} strokeWidth={2} className="shrink-0 animate-spin" />
        ) : (
          <Sparkles size={18} strokeWidth={2} className="shrink-0" />
        )}
        <span className="flex-1 leading-tight">{label}</span>
      </button>
      {note && <p dir={hasArabicLetters(note) ? "rtl" : "ltr"} className="px-1 text-caption leading-snug text-ink-muted">{note}</p>}
      {usage && (
        <p dir={hasArabicLetters(usage) ? "rtl" : "ltr"} className="px-1 text-caption leading-snug tabular-nums text-ink-subtle">
          {usage}
        </p>
      )}
    </div>
  );
}
