import { Check, Languages, RotateCcw, X } from "lucide-react";
import { signedSeconds } from "@/lib/i18n/format";
import { useEffect, useRef, useState } from "react";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { Flag } from "@/components/flag";
import type { TrackInfo } from "@/lib/player/bridge";
import { modalOverlayClose, modalOverlayEmitState, modalOverlayOpen } from "@/lib/modal-overlay";
import { languageName } from "@/lib/subtitles/language";
import { useT, t as uiText } from "@/lib/i18n";
import { useMenuSide } from "./menu-side";
import { Tooltip } from "./transport/tooltip";

type Props = {
  tracks: TrackInfo[];
  selectedId: string | null;
  delaySec: number;
  engine: "html5" | "mpv";
  onSelect: (id: string) => void;
  onDelay: (sec: number) => void;
  onOpenChange?: (open: boolean) => void;
  useOverlayPopup?: boolean;
};

function buildAudioOverlayState(props: Props) {
  return {
    tracks: props.tracks,
    selectedId: props.selectedId,
    delaySec: props.delaySec,
    engine: props.engine,
  };
}

export function AudioMenu(props: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [forceInline, setForceInline] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const { side, measure } = useMenuSide(wrap, 360);
  const useOverlay = props.useOverlayPopup === true;
  const propsRef = useRef(props);
  propsRef.current = props;
  const onOpenChange = props.onOpenChange;
  useEffect(() => {
    onOpenChange?.(open && (forceInline || !useOverlay));
  }, [open, forceInline, useOverlay, onOpenChange]);

  useEffect(() => {
    if (useOverlay) return;
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open, useOverlay]);

  useEffect(() => {
    if (!useOverlay) return;
    const offs: Array<Promise<UnlistenFn>> = [];
    offs.push(
      listen<{ id: string }>("modal://audio/select", (e) => {
        propsRef.current.onSelect(e.payload.id);
      }),
    );
    offs.push(
      listen<{ sec: number }>("modal://audio/delay", (e) => {
        propsRef.current.onDelay(e.payload.sec);
      }),
    );
    offs.push(listen("modal://closed", () => setOpen(false)));
    return () => offs.forEach((p) => p.then((fn) => fn()).catch(() => {}));
  }, [useOverlay]);

  useEffect(() => {
    if (!useOverlay || !open) return;
    void modalOverlayEmitState("audio", buildAudioOverlayState(props));
  }, [useOverlay, open, props.tracks, props.selectedId, props.delaySec, props.engine]);

  useEffect(() => {
    return () => {
      if (useOverlay && open) void modalOverlayClose();
    };
  }, [useOverlay, open]);

  const handleClick = () => {
    if (!open) measure();
    if (!useOverlay) {
      setOpen((v) => !v);
      return;
    }
    if (open) {
      void modalOverlayClose();
      setOpen(false);
      setForceInline(false);
    } else {
      void modalOverlayOpen("audio", buildAudioOverlayState(propsRef.current))
        .then(() => {
          setOpen(true);
          setForceInline(false);
        })
        .catch(() => {
          setOpen(true);
          setForceInline(true);
        });
    }
  };

  return (
    <div ref={wrap} className="relative">
      <Tooltip label={t("Audio tracks")}>
        <button
          type="button"
          onClick={handleClick}
          aria-expanded={open}
          aria-label={t("Audio")}
          className={`flex h-12 w-12 items-center justify-center rounded-full transition-colors ${
            open ? "bg-white/22 text-white" : "text-white/85 hover:bg-white/10 hover:text-white"
          }`}
        >
          <Languages size={22} strokeWidth={1.9} />
        </button>
      </Tooltip>
      {open && (forceInline || !useOverlay) && (
        <div dir="rtl" className={`absolute bottom-[calc(100%+14px)] ${side === "start" ? "left-0" : "right-0"} flex max-h-[400px] w-[360px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-lg border border-edge bg-elevated shadow-[0_24px_60px_-18px_rgba(0,0,0,0.8)]`}>
          <AudioMenuBody {...props} onClose={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

export function AudioMenuBody(props: Props & { onClose: () => void }) {
  return <MenuBody {...props} />;
}

function MenuBody(props: Props & { onClose: () => void }) {
  const t = useT();
  const { tracks, selectedId, onSelect, onClose, delaySec, onDelay, engine } = props;
  return (
    <div className="flex h-full flex-col overflow-hidden">
      <header className="flex items-center justify-between border-b border-edge-soft py-2 pe-2 ps-4">
        <div className="flex items-center gap-2.5">
          <span className="text-field font-bold text-ink">{t("Audio")}</span>
          {tracks.length > 0 && (
            <span className="text-body text-ink-muted">{tracks.length}</span>
          )}
        </div>
        <button
          onClick={onClose}
          aria-label={t("Close")}
          className="btn btn-sm btn-icon btn-quiet"
        >
          <X size={18} strokeWidth={2} />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-2">
        <TrackSection
          tracks={tracks}
          selectedId={selectedId}
          engine={engine}
          onSelect={(id) => {
            onSelect(id);
            onClose();
          }}
        />
      </div>

      <DelayRow delay={delaySec} onDelay={onDelay} disabled={engine === "html5"} />
    </div>
  );
}

function TrackSection({
  tracks,
  selectedId,
  engine,
  onSelect,
}: {
  tracks: TrackInfo[];
  selectedId: string | null;
  engine: "html5" | "mpv";
  onSelect: (id: string) => void;
}) {
  const tr = useT();
  if (tracks.length === 0) {
    return (
      <div className="px-3 py-4 text-body leading-relaxed text-ink-muted">
        {engine === "mpv"
          ? tr("This file has one audio track.")
          : tr(
              "Track switching isn't supported on the current engine. The file's default audio is playing.",
            )}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-0.5">
      {tracks.map((t) => {
        const isSel = t.id === selectedId;
        return (
          <button
            key={t.id}
            onClick={() => onSelect(t.id)}
            className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-start transition-colors ${
              isSel ? "bg-raised" : "hover:bg-raised/60"
            }`}
          >
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                isSel ? "bg-accent text-canvas" : "border-2 border-edge"
              }`}
              aria-hidden
            >
              {isSel ? <Check size={12} strokeWidth={3} /> : null}
            </span>
            {t.lang && (
              <span className="flex shrink-0">
                <Flag language={languageName(t.lang)} size="sm" showLabel={false} />
              </span>
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-label font-semibold text-ink">
                {uiText(trackTitle(t, tr))}
              </span>
              <span className="truncate text-body text-ink-muted">
                {trackSubtitle(t, tr)}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}

function trackTitle(t: TrackInfo, tr: (key: string) => string): string {
  if (t.title && t.title.trim() && t.title !== t.lang) return t.title;
  if (t.lang) return tr(languageName(t.lang));
  return t.label || tr("Track");
}

function trackSubtitle(t: TrackInfo, tr: (key: string) => string): string {
  const parts: string[] = [];
  if (t.lang && t.title && t.title !== t.lang) parts.push(tr(languageName(t.lang)));
  if (t.codec) parts.push(t.codec);
  if (t.channels) parts.push(t.channels);
  if (t.default) parts.push(tr("Default"));
  return parts.filter(Boolean).join(" · ");
}

function DelayRow({
  delay,
  onDelay,
  disabled,
}: {
  delay: number;
  onDelay: (sec: number) => void;
  disabled: boolean;
}) {
  const tr = useT();
  const round = (v: number) => Math.round(v * 100) / 100;
  return (
    <div
      className={`flex flex-col gap-2.5 px-4 py-3 border-t border-edge-soft ${
        disabled ? "opacity-40" : ""
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-label font-semibold text-ink">
          {tr("Sync Offset")}
        </span>
        <div className="flex items-center gap-2">
          <span className={`text-label font-bold tabular-nums ${delay !== 0 ? "text-accent" : "text-ink-muted"}`}>
            {signedSeconds(delay, 2)}
          </span>
          {delay !== 0 && !disabled && (
            <button
              onClick={() => onDelay(0)}
              aria-label={tr("Reset sync")}
              className="flex h-6 w-6 items-center justify-center rounded-md bg-raised text-ink-subtle transition-colors hover:bg-elevated hover:text-ink"
            >
              <RotateCcw size={12} strokeWidth={2.2} />
            </button>
          )}
        </div>
      </div>
      
      <div className="flex items-stretch overflow-hidden rounded-lg bg-raised">
        <button
          disabled={disabled}
          onClick={() => onDelay(round(delay - 0.1))}
          className="h-10 flex-1 px-2 text-label font-semibold tabular-nums text-ink-muted transition-colors hover:bg-elevated hover:text-ink active:scale-95 disabled:cursor-not-allowed"
        >
          {signedSeconds(-0.1)}
        </button>
        <div className="w-px bg-edge-soft/50" />
        <button
          disabled={disabled}
          onClick={() => onDelay(round(delay + 0.1))}
          className="h-10 flex-1 px-2 text-label font-semibold tabular-nums text-ink-muted transition-colors hover:bg-elevated hover:text-ink active:scale-95 disabled:cursor-not-allowed"
        >
          {signedSeconds(0.1)}
        </button>
      </div>
    </div>
  );
}

