import { AlertTriangle, Loader2, Plus, RefreshCw, Repeat2, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { SlotChannel } from "@/lib/multiview/store";
import { OwnText } from "@/views/live/own-text";
import { MultiPlayer } from "./multi-player";
import { t } from "@/lib/i18n";

export type SlotStatus = "loading" | "playing" | "retrying" | "offline";

const MAX_AUTO_RETRIES = 2;
const BACKOFF_MS = [2500, 6000];

export function Cell({
  channel,
  focused,
  onPick,
  onClose,
  onFocus,
  onMute,
}: {
  slot: number;
  channel: SlotChannel | null;
  focused: boolean;
  status?: SlotStatus;
  onPick: () => void;
  onClose: () => void;
  onFocus: () => void;
  onMute: () => void;
}) {
  const [status, setStatus] = useState<SlotStatus>("loading");
  const [attempt, setAttempt] = useState(0);
  const retryTimer = useRef<number | null>(null);
  const attemptsUsed = useRef(0);

  useEffect(() => {
    attemptsUsed.current = 0;
    setAttempt(0);
    setStatus("loading");
    if (retryTimer.current != null) {
      window.clearTimeout(retryTimer.current);
      retryTimer.current = null;
    }
  }, [channel?.url]);

  useEffect(() => {
    return () => {
      if (retryTimer.current != null) window.clearTimeout(retryTimer.current);
    };
  }, []);

  if (!channel) {
    return (
      <button
        onClick={onPick}
        className="group flex h-full w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-ink/25 bg-surface transition-colors hover:border-ink/50 hover:bg-elevated"
      >
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-raised text-ink-muted transition-colors group-hover:bg-ink group-hover:text-canvas">
          <Plus size={24} strokeWidth={2} />
        </span>
        <span className="text-field font-semibold text-ink-muted transition-colors group-hover:text-ink">{t("Add a channel")}</span>
      </button>
    );
  }

  const playerKey = `${channel.url}-${attempt}`;
  const exhausted = status === "offline" && attemptsUsed.current >= MAX_AUTO_RETRIES;

  const onPlayerError = () => {
    if (retryTimer.current != null) return;
    if (attemptsUsed.current >= MAX_AUTO_RETRIES) {
      setStatus("offline");
      return;
    }
    const delay = BACKOFF_MS[Math.min(attemptsUsed.current, BACKOFF_MS.length - 1)];
    setStatus("retrying");
    retryTimer.current = window.setTimeout(() => {
      retryTimer.current = null;
      attemptsUsed.current += 1;
      setAttempt((n) => n + 1);
      setStatus("loading");
    }, delay);
  };

  const onPlayerPlaying = () => {
    if (retryTimer.current != null) {
      window.clearTimeout(retryTimer.current);
      retryTimer.current = null;
    }
    attemptsUsed.current = 0;
    setStatus("playing");
  };

  const manualRetry = () => {
    if (retryTimer.current != null) {
      window.clearTimeout(retryTimer.current);
      retryTimer.current = null;
    }
    attemptsUsed.current = 0;
    setStatus("loading");
    setAttempt((n) => n + 1);
  };

  return (
    <div
      onClick={onFocus}
      className={`group/cell relative h-full w-full overflow-hidden rounded-xl bg-surface ring-1 transition-[box-shadow] ${
        focused ? "ring-2 ring-accent" : "ring-edge hover:ring-ink/30"
      }`}
    >
      <div
        className={`absolute inset-x-0 top-0 z-10 flex h-16 items-start gap-2 bg-gradient-to-b from-black/80 to-transparent pe-2 ps-4 pt-1.5 text-white transition-opacity duration-200 ${
          status === "playing" ? "opacity-0 group-has-[:focus-visible]/cell:opacity-100 group-hover/cell:opacity-100" : ""
        }`}
      >
        <OwnText className="text-label font-semibold leading-8">{channel.name}</OwnText>
        <div className="ms-auto flex items-center gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onPick();
            }}
            aria-label={t("Change channel")}
            title={t("Change channel")}
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/20 hover:text-white"
          >
            <Repeat2 size={16} />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              if (focused) onMute();
              else onFocus();
            }}
            aria-label={focused ? t("Mute") : t("Unmute this cell")}
            title={focused ? t("Mute") : t("Unmute this cell")}
            className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
              focused ? "bg-accent text-canvas" : "text-white/80 hover:bg-white/20 hover:text-white"
            }`}
          >
            {focused ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label={t("Close cell")}
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-danger hover:text-white"
          >
            <X size={16} />
          </button>
        </div>
      </div>
      <div className="absolute inset-0 bg-black">
        {!exhausted && (
          <MultiPlayer
            key={playerKey}
            url={channel.url}
            muted={!focused}
            onPlaying={onPlayerPlaying}
            onError={onPlayerError}
          />
        )}
        {status !== "playing" && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/70">
            {status === "offline" ? (
              <>
                <AlertTriangle size={28} strokeWidth={1.6} className="text-danger" />
                <span className="text-field font-semibold text-white">{t("Stream offline")}</span>
                {exhausted && (
                  <p className="max-w-[320px] text-balance px-4 text-center text-body text-white/70">
                    {t("If multiple streams are running, your IPTV provider may limit concurrent connections.")}
                  </p>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    manualRetry();
                  }}
                  className="pointer-events-auto mt-1 flex h-9 items-center gap-2 rounded-full bg-white/15 px-4 text-label font-medium text-white transition-colors hover:bg-white/25"
                >
                  <RefreshCw size={16} />
                  {t("Retry")}
                </button>
              </>
            ) : (
              <>
                <Loader2 size={24} className="animate-spin" />
                {status === "retrying" && (
                  <span className="text-body font-medium">{t("Reconnecting…")}</span>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
