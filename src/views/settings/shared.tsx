import { Kashida } from "@/components/kashida";
import { Check, ExternalLink, Eye, Info, Key, Lock } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { openUrl } from "@/lib/window";
import { useT, t as uiText } from "@/lib/i18n";
import { HoverPreviewCard } from "./setting-preview";

export type SectionId =
  | "basics"
  | "account"
  | "library"
  | "trakt"
  | "anilist"
  | "mal"
  | "simkl"
  | "letterboxd"
  | "relay"
  | "streaming"
  | "streamFilters"
  | "p2p"
  | "language"
  | "player"
  | "mpv"
  | "anime"
  | "playerLayout"
  | "hotkeys"
  | "theme"
  | "webhooks"
  | "bug"
  | "advanced";

export const SettingsActiveContext = createContext<{ setActive: (s: SectionId) => void } | null>(null);

export function useSettingsActiveContext() {
  const v = useContext(SettingsActiveContext);
  if (!v) throw new Error("SettingsActiveContext missing");
  return v;
}

export function ExtLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <button
      onClick={() => openUrl(href)}
      className="inline-flex items-center gap-1 text-ink underline-offset-4 hover:underline"
    >
      {children} <ExternalLink size={12} />
    </button>
  );
}

/** A clear "Get key" button that opens the site where the key is made. */
export function GetKeyButton({ href }: { href: string }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={() => openUrl(href)}
      className="inline-flex h-10 items-center gap-1.5 rounded-full bg-accent px-3.5 text-body font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
    >
      {t("Get key")} <ExternalLink size={13} />
    </button>
  );
}

/** Section id from its title, in any script: Arabic titles need ids of their own too. */
export function settingsAnchor(title: string): string {
  return "set-" + title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/(^-+|-+$)/g, "");
}

export function Section({
  title,
  subtitle,
  untitled = false,
  children,
}: {
  title: string;
  subtitle?: string;
  /** The page's own title already says it. */
  untitled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      id={settingsAnchor(title)}
      aria-label={untitled ? title : undefined}
      className="flex scroll-mt-28 flex-col gap-3 not-first:mt-10 [header+&]:mt-0!"
    >
      {!untitled && (
        <div className="flex flex-col gap-1 pb-2">
          <h2 className="section-title"><Kashida max={1}>{title}</Kashida></h2>
          {subtitle && <p className="text-label text-ink-muted">{uiText(subtitle)}</p>}
        </div>
      )}
      {children}
    </section>
  );
}

export function KeyField({
  label,
  placeholder,
  value,
  onChange,
  onSave,
  saved,
  help,
  iconSrc,
  iconBg,
  headerExtra,
  badge,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  onSave: () => void;
  saved: boolean;
  help: React.ReactNode;
  iconSrc?: string;
  iconBg?: string;
  headerExtra?: React.ReactNode;
  badge?: string;
}) {
  const t = useT();
  const [reveal, setReveal] = useState(false);
  const [initialValue, setInitialValue] = useState(value);
  useEffect(() => {
    if (saved) setInitialValue(value);
  }, [saved, value]);
  const dirty = value.trim() !== initialValue.trim();
  const showSave = dirty;

  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const stateRef = useRef({ dirty, value });
  stateRef.current = { dirty, value };

  useEffect(() => {
    if (!dirty) return;
    const t = window.setTimeout(() => {
      if (stateRef.current.dirty) onSaveRef.current();
    }, 700);
    return () => window.clearTimeout(t);
  }, [dirty, value]);

  useEffect(() => {
    return () => {
      if (stateRef.current.dirty) onSaveRef.current();
    };
  }, []);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <label className="text-label font-semibold text-ink-muted">
            {label}
          </label>
          {badge && (
            <span className="rounded-full bg-accent/15 px-2 py-[3px] text-caption font-semibold text-accent">
              {badge}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          {headerExtra}
          {!headerExtra && value.length > 0 && !showSave && (
            <span className="flex items-center gap-1.5 text-body font-medium text-accent transition-colors">
              <span className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_6px_rgba(0,200,140,0.5)]" />
              {saved ? t("Saved") : t("Active")}
            </span>
          )}
        </div>
      </div>
      <div className="field flex min-h-14 items-center gap-3">
        {iconSrc ? (
          iconBg ? (
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-md p-1"
              style={{ backgroundColor: iconBg }}
            >
              <img src={iconSrc} alt="" draggable={false} className="h-full w-full object-contain" />
            </span>
          ) : (
            <img
              src={iconSrc}
              alt=""
              draggable={false}
              className="h-7 w-7 shrink-0 rounded-md object-contain"
            />
          )
        ) : (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-canvas text-ink-subtle ring-1 ring-edge-soft">
            <Key size={14} />
          </span>
        )}
        <input
          type={reveal ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => {
            if (stateRef.current.dirty) onSaveRef.current();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && dirty) {
              e.preventDefault();
              onSave();
            }
          }}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          className="field-bare"
        />
        {value.length > 0 && (
          <button
            type="button"
            onClick={() => setReveal((v) => !v)}
            aria-label={reveal ? t("Hide") : t("Show")}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-subtle transition-colors hover:bg-canvas/40 hover:text-ink"
          >
            {reveal ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path
                  d="M3 12s3.5-7 9-7 9 7 9 7-3.5 7-9 7-9-7-9-7z"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="12" cy="12" r="2.7" stroke="currentColor" strokeWidth="1.6" />
                <path d="M4 4l16 16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path
                  d="M3 12s3.5-7 9-7 9 7 9 7-3.5 7-9 7-9-7-9-7z"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="12" cy="12" r="2.7" stroke="currentColor" strokeWidth="1.6" />
              </svg>
            )}
          </button>
        )}
        <div
          className={`flex shrink-0 items-center transition-all ${
            showSave || saved ? "ms-1 w-auto opacity-100" : "w-0 overflow-hidden opacity-0"
          }`}
        >
          <button
            type="button"
            onClick={onSave}
            disabled={!showSave && !saved}
            className={`relative flex h-10 items-center justify-center overflow-hidden rounded-xl px-4 text-body font-semibold transition-all ${
              saved
                ? "bg-accent/15 text-accent"
                : "bg-ink text-canvas hover:scale-[1.02] active:scale-[0.97]"
            }`}
          >
            <span
              className={`flex items-center gap-1.5 transition-all ${
                saved ? "translate-y-0 opacity-100" : "absolute translate-y-3 opacity-0"
              }`}
            >
              <Check size={14} strokeWidth={2.6} />
              {t("Saved")}
            </span>
            <span
              className={`flex items-center transition-all ${
                saved ? "absolute -translate-y-3 opacity-0" : "translate-y-0 opacity-100"
              }`}
            >
              {t("Save")}
            </span>
          </button>
        </div>
      </div>
      <p className="text-body text-ink-muted">{help}</p>
    </div>
  );
}

/** The picture of a switch. The control itself is the row or button around it. */
export function Switch({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors ${on ? "bg-accent" : "bg-edge"}`}
    >
      <span
        className={`h-5 w-5 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.4)] transition-transform ${
          on ? "translate-x-5 rtl:-translate-x-5" : ""
        }`}
      />
    </span>
  );
}

/** A round icon at the start of a row, lit while the row is on. */
export function RowIcon({ on = false, children }: { on?: boolean; children: React.ReactNode }) {
  return (
    <span
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
        on ? "bg-accent/15 text-accent" : "bg-raised text-ink-muted"
      }`}
    >
      {children}
    </span>
  );
}

/** One setting that is on or off; the whole row is the button. */
export function ToggleRow({
  id,
  label,
  badge,
  sub,
  value,
  onChange,
  leading,
  lockReason,
  forced = false,
  note,
  preview,
}: {
  id?: string;
  label: string;
  /** Small chip after the label, e.g. "Experimental". */
  badge?: string;
  sub?: React.ReactNode;
  value: boolean;
  onChange: (v: boolean) => void;
  leading?: React.ReactNode;
  /** Why the setting can't be changed now. Locks the row. */
  lockReason?: string;
  /** What a locked setting really does: on instead of off. */
  forced?: boolean;
  /** Something the reader should know about how this setting works now. */
  note?: string;
  preview?: React.ReactNode;
}) {
  const locked = !!lockReason;
  const effective = locked ? forced : value;
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const [hover, setHover] = useState(false);
  const hoverTimer = useRef<number | null>(null);
  const openPreview = () => {
    if (!preview) return;
    if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setHover(true), 200);
  };
  const closePreview = () => {
    if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
    setHover(false);
  };
  useEffect(() => () => {
    if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
  }, []);
  return (
    <button
      ref={btnRef}
      id={id}
      type="button"
      role="switch"
      aria-checked={effective}
      onClick={() => !locked && onChange(!value)}
      onMouseEnter={openPreview}
      onMouseLeave={closePreview}
      onFocus={openPreview}
      onBlur={closePreview}
      disabled={locked}
      className={`relative flex scroll-mt-28 items-center justify-between gap-4 rounded-xl bg-surface px-5 py-4 text-start transition-colors ${
        locked ? "cursor-not-allowed" : "hover:bg-elevated"
      }`}
    >
      {preview && <HoverPreviewCard open={hover} anchorRef={btnRef}>{preview}</HoverPreviewCard>}
      <span className="flex min-w-0 flex-1 items-center gap-3.5">
        {leading && <span className={locked ? "opacity-50 saturate-50" : ""}>{leading}</span>}
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className={`text-label font-medium ${locked ? "text-ink-muted" : "text-ink"}`}>{uiText(label)}</span>
            {badge && <Badge>{badge}</Badge>}
          </span>
          {sub && <span className="text-body text-ink-muted">{(typeof sub === "string" ? uiText(sub) : sub)}</span>}
          {lockReason ? <Why icon="lock">{lockReason}</Why> : note ? <Why>{note}</Why> : null}
        </span>
      </span>
      <span className={`flex shrink-0 items-center gap-4 ${locked ? "opacity-45" : ""}`}>
        {preview && (
          <span className={`flex items-center gap-1.5 text-caption font-medium transition-colors ${hover ? "text-accent" : "text-ink-subtle"}`}>
            <Eye size={16} />
            {uiText("Preview")}
          </span>
        )}
        <Switch on={effective} />
      </span>
    </button>
  );
}

/** A name and description with a control beside them, or under them when there is no room. */
export function SettingRow({
  id,
  label,
  sub,
  note,
  leading,
  children,
}: {
  id?: string;
  label: string;
  sub?: React.ReactNode;
  note?: string;
  leading?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div
      id={id}
      className="flex scroll-mt-28 flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl bg-surface px-5 py-4"
    >
      <div className="flex min-w-0 flex-[1_1_17rem] items-center gap-3.5">
        {leading}
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-label font-medium text-ink">{label}</span>
          {sub && <span className="text-body text-ink-muted">{sub}</span>}
          {note && <Why>{note}</Why>}
        </div>
      </div>
      {children}
    </div>
  );
}

/** One choice of a few, with room to explain it. */
export function ChoiceRow({
  label,
  sub,
  badge,
  badgeTone = "accent",
  selected,
  onSelect,
  disabled = false,
}: {
  label: string;
  sub?: React.ReactNode;
  badge?: string;
  badgeTone?: "plain" | "accent";
  selected: boolean;
  onSelect: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      disabled={disabled}
      className={`flex items-start gap-3.5 rounded-xl px-5 py-4 text-start transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
        selected ? "bg-elevated ring-2 ring-inset ring-ink/80" : "bg-surface enabled:hover:bg-elevated"
      }`}
    >
      <span
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
          selected ? "border-ink" : "border-edge"
        }`}
      >
        {selected && <span className="h-2.5 w-2.5 rounded-full bg-ink" />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="text-label font-semibold text-ink">{uiText(label)}</span>
          {badge && <Badge tone={badgeTone}>{badge}</Badge>}
        </span>
        {sub && <span className="text-body text-ink-muted">{(typeof sub === "string" ? uiText(sub) : sub)}</span>}
      </span>
    </button>
  );
}

export function Badge({ children, tone = "plain" }: { children: React.ReactNode; tone?: "plain" | "accent" }) {
  return (
    <span
      className={`shrink-0 rounded-md px-2 py-0.5 text-caption font-semibold ${
        tone === "accent" ? "bg-accent/15 text-accent" : "bg-ink/10 text-ink-muted"
      }`}
    >
      {children}
    </span>
  );
}

/**
 * Says which setting wins when two of them meet, right where the reader would
 * otherwise wonder why nothing changed.
 */
export function Why({ children, icon = "info" }: { children: React.ReactNode; icon?: "info" | "lock" }) {
  const Icon = icon === "lock" ? Lock : Info;
  return (
    <span className="mt-1 flex items-start gap-2 text-body font-medium text-accent">
      <Icon size={15} strokeWidth={2.2} className="mt-1 shrink-0" aria-hidden />
      <span className="min-w-0">{children}</span>
    </span>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  disabled = false,
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  const t = useT();
  return (
    <div className={`flex w-fit max-w-full flex-wrap gap-1 rounded-xl bg-canvas/50 p-1 ring-1 ring-edge-soft ${disabled ? "opacity-50" : ""}`}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          disabled={disabled}
          aria-pressed={value === o.value}
          className={`min-h-10 min-w-11 rounded-xl px-4 py-1 text-body font-semibold transition-colors disabled:cursor-not-allowed ${
            value === o.value ? "bg-ink text-canvas" : "text-ink-muted enabled:hover:bg-raised enabled:hover:text-ink"
          }`}
        >
          {t(o.label)}
        </button>
      ))}
    </div>
  );
}
