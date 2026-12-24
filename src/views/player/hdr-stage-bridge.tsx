import type { TrackInfo } from "@/lib/player/bridge";
import { useEffect, useRef } from "react";
import { hdrOverlayEmitProps } from "@/lib/hdr-overlay";
import { forgetHolds, sendSubsSignal, useSubsState, type Signal } from "@/lib/subtitles/ai/state";
import type { HdrStagePayload, SubToAdd } from "../hdr-overlay-app";

export type HdrStageHandlers = {
  playPause: () => void;
  fullscreen: () => void;
  seek: (sec: number) => void;
  seekStep: (delta: number) => void;
  rememberSub: (t: Partial<TrackInfo> | null) => void;
  pip: () => void;
  cast: () => void;
  back: () => void;
  prevEp: () => void;
  nextEp: () => void;
  pickAnother: () => void;
  screenshot: () => void;
  menuOpen: (open: boolean) => void;
  activity: () => void;
  addSub: (s: SubToAdd) => Promise<boolean>;
};

export function HdrStageBridge({
  active,
  payload: stage,
  handlers,
}: {
  active: boolean;
  payload: Omit<HdrStagePayload, "subs" | "subAdded">;
  handlers: HdrStageHandlers;
}) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const subs = useSubsState();
  const subAdded = useRef<HdrStagePayload["subAdded"]>(null);
  const payloadRef = useRef<HdrStagePayload>(null!);
  payloadRef.current = { ...stage, subs, subAdded: subAdded.current };

  useEffect(() => {
    if (!active) return;
    void hdrOverlayEmitProps(payloadRef.current);
  }, [active, stage, subs]);

  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => void hdrOverlayEmitProps(payloadRef.current), 1000);
    return () => window.clearInterval(id);
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const isTauri = "__TAURI__" in window || "__TAURI_INTERNALS__" in window;
    if (!isTauri) return;
    let cancelled = false;
    const offs: Array<() => void> = [];
    void (async () => {
      const { listen } = await import("@tauri-apps/api/event");
      const bind = async (event: string, fn: (p: unknown) => void) => {
        const off = await listen(event, (e) => fn(e.payload));
        if (cancelled) off();
        else offs.push(off);
      };
      const h = () => handlersRef.current;
      await bind("hdr-stage://play-pause", () => h().playPause());
      await bind("hdr-stage://fullscreen", () => h().fullscreen());
      await bind("hdr-stage://seek", (p) => h().seek((p as { sec: number }).sec));
      await bind("hdr-stage://seek-step", (p) => h().seekStep((p as { delta: number }).delta));
      await bind("hdr-stage://remember-sub", (p) => {
        h().rememberSub((p as { track: Partial<TrackInfo> | null }).track);
      });
      await bind("hdr-stage://subs-signal", (p) => sendSubsSignal(p as Signal));
      await bind("hdr-stage://add-sub", async (p) => {
        const sub = p as SubToAdd;
        subAdded.current = { id: sub.id, ok: await h().addSub(sub) };
        void hdrOverlayEmitProps({ ...payloadRef.current, subAdded: subAdded.current });
      });
      await bind("hdr-stage://pip", () => h().pip());
      await bind("hdr-stage://cast", () => h().cast());
      await bind("hdr-stage://back", () => h().back());
      await bind("hdr-stage://prev-ep", () => h().prevEp());
      await bind("hdr-stage://next-ep", () => h().nextEp());
      await bind("hdr-stage://pick-another", () => h().pickAnother());
      await bind("hdr-stage://screenshot", () => h().screenshot());
      await bind("hdr-stage://menu-open", (p) => h().menuOpen((p as { open: boolean }).open));
      await bind("hdr-stage://activity", () => h().activity());
      await bind("hdr-stage://request", () => void hdrOverlayEmitProps(payloadRef.current));
    })();
    return () => {
      cancelled = true;
      for (const off of offs) off();
      forgetHolds(); // that window may have closed in the middle of one
    };
  }, [active]);

  return null;
}
