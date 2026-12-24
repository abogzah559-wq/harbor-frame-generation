import { Component, useEffect, useMemo, useRef, useState } from "react";
import { AuthProvider } from "@/lib/auth";
import { SettingsProvider } from "@/lib/settings";
import { ShellLayer } from "./player/shell-layer";
import { DragClickStage } from "./player/drag-click-stage";
import { TooHeavyNote } from "@/components/player/boost/too-heavy-note";
import { ArabicSubsBadge } from "@/components/player/arabic-subs-badge";
import { emptySnapshot, type PlayerSnapshot } from "@/lib/player/bridge";
import { createForwardingMpvBridge } from "@/lib/player/mpv-forward";
import { hdrOverlayEmitAction, onHdrStageProps } from "@/lib/hdr-overlay";
import { onSubsSignal, setSubsState, type SubsState } from "@/lib/subtitles/ai/state";
import type { PlayerSrc } from "@/lib/view";
import { randomUuid } from "@/lib/uuid";
import { secondLine } from "./player/player-utils";
import { episodeLabel } from "@/lib/i18n/format";

export type HdrStagePayload = {
  snap: PlayerSnapshot;
  src: PlayerSrc;
  shellId: string;
  engine: "html5" | "mpv";
  visible: boolean;
  fullscreen: boolean;
  resolvedImdbId: string | null;
  tmdbKey: string | null;
  canChangeEpisode: boolean;
  hasPrevEp: boolean;
  hasNextEp: boolean;
  pipMode: boolean;
  subs: SubsState;
  /** how the last subtitle this window asked for turned out */
  subAdded: { id: string; ok: boolean } | null;
};

/** A subtitle this window asks the main one to add. */
export type SubToAdd = { id: string; url: string; lang?: string; title?: string; select?: boolean };

const SUB_ANSWER_MS = 60_000;

function emitDead() {
  void hdrOverlayEmitAction("hdr-stage://dead", {});
}

class OverlayErrorBoundary extends Component<{ children: React.ReactNode }, { crashed: boolean }> {
  state = { crashed: false };
  static getDerivedStateFromError() {
    return { crashed: true };
  }
  componentDidCatch() {
    emitDead();
  }
  render() {
    return this.state.crashed ? null : this.props.children;
  }
}

export function HdrOverlayApp() {
  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    const root = document.getElementById("root");
    if (root) root.style.background = "transparent";
    window.addEventListener("beforeunload", emitDead);
    window.addEventListener("pagehide", emitDead);
    return () => {
      window.removeEventListener("beforeunload", emitDead);
      window.removeEventListener("pagehide", emitDead);
    };
  }, []);
  return (
    <AuthProvider>
      <SettingsProvider>
        <OverlayErrorBoundary>
          <HdrOverlayChrome />
        </OverlayErrorBoundary>
      </SettingsProvider>
    </AuthProvider>
  );
}

function HdrOverlayChrome() {
  const [payload, setPayload] = useState<HdrStagePayload | null>(null);
  const askedSubs = useRef(new Map<string, (ok: boolean) => void>());
  const bridge = useMemo(
    () =>
      createForwardingMpvBridge({
        addSubtitle: (url, lang, title, select) =>
          new Promise((done) => {
            const sub: SubToAdd = { id: randomUuid(), url, lang, title, select };
            const answer = (ok: boolean) => {
              window.clearTimeout(timer);
              askedSubs.current.delete(sub.id);
              done(ok);
            };
            const timer = window.setTimeout(() => answer(false), SUB_ANSWER_MS);
            askedSubs.current.set(sub.id, answer);
            void hdrOverlayEmitAction("hdr-stage://add-sub", sub);
          }),
      }),
    [],
  );
  const bridgeRef = useRef(bridge);
  const snapRef = useRef<PlayerSnapshot>(emptySnapshot);
  const gotPayloadRef = useRef(false);

  useEffect(() => {
    const un = onHdrStageProps<HdrStagePayload>((p) => {
      gotPayloadRef.current = true;
      setPayload(p);
      snapRef.current = p.snap;
      bridge.pushSnapshot(p.snap);
      setSubsState(p.subs);
      if (p.subAdded) askedSubs.current.get(p.subAdded.id)?.(p.subAdded.ok);
    });
    void hdrOverlayEmitAction("hdr-stage://request", {});
    let tries = 0;
    const id = window.setInterval(() => {
      if (gotPayloadRef.current || tries++ > 40) {
        window.clearInterval(id);
        return;
      }
      void hdrOverlayEmitAction("hdr-stage://request", {});
    }, 150);
    return () => {
      window.clearInterval(id);
      void un.then((fn) => fn()).catch(() => {});
    };
  }, [bridge]);

  // The translation runs in the main window; what is pressed here is meant for it.
  useEffect(() => {
    let sent: Promise<unknown> = Promise.resolve();
    return onSubsSignal((s) => {
      sent = sent.then(() => hdrOverlayEmitAction("hdr-stage://subs-signal", s));
    });
  }, []);

  useEffect(() => {
    if (!payload) return;
    const id = requestAnimationFrame(() => void hdrOverlayEmitAction("hdr-stage://ready", {}));
    return () => cancelAnimationFrame(id);
  }, [payload]);

  useEffect(() => {
    let last = 0;
    const onMove = () => {
      const now = performance.now();
      if (now - last < 200) return;
      last = now;
      void hdrOverlayEmitAction("hdr-stage://activity", {});
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  if (!payload) return <div className="fixed inset-0" style={{ background: "transparent" }} />;
  const { snap, src } = payload;

  const act = (event: string, args: unknown = {}) => hdrOverlayEmitAction(event, args);
  const download = {
    status: { kind: "idle" } as const,
    start: async () => {},
    cancel: () => {},
    reveal: async () => {},
    reset: () => {},
  };

  return (
    <div className="fixed inset-0 overflow-hidden" style={{ background: "transparent" }}>
      <DragClickStage
        drawMode={false}
        pipMode={payload.pipMode}
        onClick={() => act("hdr-stage://play-pause")}
        onDoubleClick={() => act("hdr-stage://fullscreen")}
      />
      <ShellLayer
        shellId={payload.shellId}
        shellSnap={snap}
        snapRef={snapRef}
        bridgeRef={bridgeRef}
        engine={payload.engine}
        visible={payload.visible}
        fullscreen={payload.fullscreen}
        drawMode={false}
        hideOthersDrawings={false}
        pipMode={payload.pipMode}
        showDraw={false}
        metaId={src.meta.id}
        onMenuOpenChange={(open) => act("hdr-stage://menu-open", { open })}
        onBack={() => act("hdr-stage://back")}
        onPlayPause={() => act("hdr-stage://play-pause")}
        onSeek={(sec) => act("hdr-stage://seek", { sec })}
        onSeekStep={(delta) => act("hdr-stage://seek-step", { delta })}
        rememberSubChoice={(t) => act("hdr-stage://remember-sub", { track: t ?? null })}
        onPiP={() => act("hdr-stage://pip")}
        onFullscreen={() => act("hdr-stage://fullscreen")}
        openCastMenu={() => act("hdr-stage://cast")}
        onToggleDraw={() => {}}
        onToggleHideOthers={() => {}}
        onClearDraw={() => {}}
        onScreenshot={() => act("hdr-stage://screenshot")}
        onPickAnother={() => act("hdr-stage://pick-another")}
        canPickAnother={false}
        title={src.title}
        subtitle={secondLine(src)}
        hoverTitle={src.meta.name}
        hoverSub={
          src.episode
            ? episodeLabel(src.episode.imdbSeason ?? src.episode.season, src.episode.imdbEpisode ?? src.episode.episode)
            : undefined
        }
        hasPrevEp={payload.hasPrevEp}
        hasNextEp={payload.hasNextEp}
        onPrevEp={() => act("hdr-stage://prev-ep")}
        onNextEp={() => act("hdr-stage://next-ep")}
        metaImdbId={payload.resolvedImdbId}
        metaTitle={src.meta.name ?? null}
        metaReleaseDate={src.meta.releaseDate ?? null}
        meta={src.meta}
        tmdbKey={payload.tmdbKey}
        season={src.episode?.season ?? null}
        episode={src.episode?.episode ?? null}
        download={download}
        sleep={undefined}
      />
      {!payload.pipMode && (
        <>
          <ArabicSubsBadge chromeVisible={payload.visible} />
          <TooHeavyNote playing={snap.status === "playing"} />
        </>
      )}
    </div>
  );
}
