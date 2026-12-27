import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { knownAudioDevice } from "./audio-device";
import { createAudioFilters } from "./audio-filters";
import { announceAudio, audioLogger, type AudioReport } from "./audio-reports";
import { withSharpen } from "./sharpen";
import {
  emptySnapshot,
  type PlayerBridge,
  type PlayerCapabilities,
  type PlayerSnapshot,
  type PlayerSource,
  type TrackInfo,
} from "./bridge";
import { t } from "@/lib/i18n";

export type MpvProbe = {
  available: boolean;
  binary: string | null;
  version: string | null;
  error: string | null;
};


// Subtitle downloads: many results come from the same host, so space the
// requests out and back off for a minute when a host answers 429.
const subHostCooldown = new Map<string, number>();
const subHostLast = new Map<string, number>();
function subHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
}
function subHostBlocked(host: string): boolean {
  const until = subHostCooldown.get(host);
  return until != null && Date.now() < until;
}
async function subHostSpacing(host: string): Promise<void> {
  const gap = 400;
  const last = subHostLast.get(host) ?? 0;
  const wait = last + gap - Date.now();
  subHostLast.set(host, Math.max(Date.now(), last + gap));
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}

export async function probeMpv(): Promise<MpvProbe> {
  try {
    return await invoke<MpvProbe>("mpv_probe");
  } catch (e) {
    return {
      available: false,
      binary: null,
      version: null,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}

type MpvEvent =
  | {
      event: "property-change";
      id?: number;
      name: string;
      data: unknown;
    }
  | { event: "end-file"; reason?: string }
  | { event: "playback-restart" }
  | { event: "file-loaded" }
  | { event: string; [k: string]: unknown };

export type MpvRect = {
  cssLeft: number;
  cssTop: number;
  cssWidth: number;
  cssHeight: number;
  cssViewW: number;
  cssViewH: number;
};

export type MpvOptions = {
  anime4k: boolean;
  hdrToSdr: boolean;
  embed?: boolean;
  anime4kShaders?: string[];
  d3d11Flip?: boolean;
  macEdr?: boolean;
  extraOptions?: string;
  getEmbedRect?: () => Promise<MpvRect | null> | MpvRect | null;
};

const DEFAULT_UA = "VLC/3.0.20 LibVLC/3.0.20";

async function applyHeaderProps(headers?: Record<string, string>): Promise<void> {
  let ua = DEFAULT_UA;
  const fields: string[] = [];
  for (const [k, v] of Object.entries(headers ?? {})) {
    if (k.toLowerCase() === "user-agent") ua = v;
    else fields.push(`${k}: ${v}`);
  }
  await invoke("mpv_set_property", { name: "user-agent", value: ua }).catch(() => {});
  await invoke("mpv_set_property", { name: "http-header-fields", value: fields.join(",") }).catch(() => {});
}

export function createMpvBridge(mpvOptions?: MpvOptions): PlayerBridge {
  let host: HTMLElement | null = null;
  let snap: PlayerSnapshot = { ...emptySnapshot };
  const audioFilters = createAudioFilters();
  let logAudio = audioLogger();
  /** A connected device that would not open; left alone for this playback,
   *  unless it is picked again or was away in the meantime. */
  let refusedAudioDevice: string | null = null;
  /** The sound does not come from the chosen device: hear when it is back. */
  let awaitingDevice = false;
  const awaitDevice = () => {
    awaitingDevice = true;
    if (mpvStarted) invoke("mpv_watch_audio_devices").catch(() => {});
  };
  const handleAudioReport = (report: AudioReport) => {
    if (report.state === "recovered") {
      if (report.device) {
        refusedAudioDevice = report.device;
        awaitDevice();
      }
      if (report.steps.includes("clear-filters")) audioFilters.onCleared();
    }
    announceAudio(report);
  };
  const listeners = new Set<(s: PlayerSnapshot) => void>();
  let unlistenEvent: UnlistenFn | null = null;
  let unlistenLog: UnlistenFn | null = null;
  let pendingTracks: Record<string, unknown[]> = {};
  let geomTimer: number | null = null;
  let geomKickHandler: ((e?: Event) => void) | null = null;
  let geomForceHandler: (() => void) | null = null;
  let geomResizeObserver: ResizeObserver | null = null;
  let geomTauriUnlisten: Array<() => void> = [];
  let mpvStarted = false;
  /** Set by destroy(): late callers (e.g. subtitle autoload) must stop here. */
  let destroyed = false;
  let suppressEndFileUntil = 0;
  let svpFilterFailed = false;
  const urlByExternalFilename = new Map<string, string>();

  const handleSvpFilterFailure = () => {
    if (svpFilterFailed) return;
    if (!(mpvOptions?.extraOptions ?? "").includes("vapoursynth")) return;
    svpFilterFailed = true;
    invoke("mpv_set_property", { name: "vf", value: "" }).catch(() => {});
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("harbor:svp-failed"));
    }
  };

  const emit = () => {
    const next: PlayerSnapshot = { ...snap };
    listeners.forEach((l) => l(next));
  };

  const handleEvent = (raw: MpvEvent) => {
    if (raw.event === "log") {
      const prefix = String((raw as { prefix?: unknown }).prefix ?? "");
      const level = String((raw as { level?: unknown }).level ?? "");
      const text = String((raw as { text?: unknown }).text ?? "");
      logAudio(prefix, level, text);
      if (
        text.includes("Creating filter 'vapoursynth' failed") ||
        (prefix.includes("vapoursynth") && (level === "fatal" || level === "error"))
      ) {
        handleSvpFilterFailure();
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("harbor:vapoursynth-error", { detail: text }));
        }
      }
      return;
    }
    if (raw.event === "audio") {
      handleAudioReport(raw as unknown as AudioReport);
      return;
    }
    if (raw.event === "property-change") {
      const name = raw.name;
      const data = raw.data;
      if (name === "time-pos" && typeof data === "number") snap.positionSec = data;
      if (name === "duration" && typeof data === "number") snap.durationSec = data;
      if (name === "file-size") snap.fileBytes = typeof data === "number" && data > 0 ? data : null;
      if (name === "pause" && typeof data === "boolean") {
        snap.status = data ? "paused" : "playing";
      }
      if (name === "eof-reached" && data === true) snap.status = "ended";
      if (name === "volume" && typeof data === "number") snap.volume = data / 100;
      if (name === "mute" && typeof data === "boolean") snap.muted = data;
      if (name === "track-list" && Array.isArray(data)) {
        const list = data as Array<Record<string, unknown>>;
        pendingTracks["track-list"] = list;
        const audio: TrackInfo[] = [];
        const subs: TrackInfo[] = [];
        for (const t of list) {
          const type = String(t.type ?? "");
          const id = String(t.id ?? "");
          const lang = (t.lang ?? t.language) as string | undefined;
          const title = t.title as string | undefined;
          const codecDesc = (t["codec-desc"] as string | undefined) || (t.codec as string | undefined);
          const channels = t["demux-channels"] as string | undefined;
          const channelCount = typeof t["demux-channel-count"] === "number"
            ? (t["demux-channel-count"] as number)
            : undefined;
          const external = t.external === true;
          const externalFilename = t["external-filename"] as string | undefined;
          const forced = t.forced === true;
          const isDefault = t.default === true;
          const hearingImpaired = t["hearing-impaired"] === true;
          const selected = t.selected === true;
          const codec = codecDesc ? codecDesc.toUpperCase() : undefined;
          const baseLabel = title || lang || `${type} ${id}`;
          const tags: string[] = [];
          if (codec) tags.push(codec);
          if (type === "audio" && channels) tags.push(channels);
          if (forced) tags.push("Forced");
          if (hearingImpaired) tags.push("SDH");
          if (external) tags.push("External");
          const label = tags.length > 0 ? `${baseLabel} · ${tags.join(" · ")}` : baseLabel;
          const info: TrackInfo = {
            id,
            label,
            lang,
            kind: type === "audio" ? "audio" : "subtitle",
            selected,
            codec,
            channels,
            channelCount,
            title,
            external,
            externalFilename,
            forced,
            default: isDefault,
            hearingImpaired,
            url: external && externalFilename ? (urlByExternalFilename.get(externalFilename) ?? undefined) : undefined,
          };
          if (type === "audio") audio.push(info);
          else if (type === "sub") subs.push(info);
        }
        snap.audioTracks = audio;
        snap.subtitleTracks = subs;
      }
      if (name === "sub-delay" && typeof data === "number") snap.subDelaySec = data;
      if (name === "audio-delay" && typeof data === "number") snap.audioDelaySec = data;
      if (name === "sub-text") snap.subText = typeof data === "string" ? data : "";
      if (name === "sub-start" && typeof data === "number") snap.subStartSec = data;
      if (name === "dwidth" && typeof data === "number") snap.videoWidth = data;
      if (name === "dheight" && typeof data === "number") snap.videoHeight = data;
      if (name === "video-params/gamma" && typeof data === "string" && data) snap.hdrGamma = data;
      if (name === "demuxer-cache-duration" && typeof data === "number") snap.bufferedSec = data;
      if (name === "af") {
        const repr = typeof data === "string" ? data : JSON.stringify(data ?? "");
        snap.audioNormalize = repr.includes("dynaudnorm");
      }
      if (name === "chapter-list" && Array.isArray(data)) {
        const list = data as Array<Record<string, unknown>>;
        snap.chapters = list
          .map((c) => ({
            title: typeof c.title === "string" ? c.title : "",
            startSec: typeof c.time === "number" ? c.time : 0,
          }))
          .filter((c) => Number.isFinite(c.startSec) && c.startSec >= 0)
          .sort((a, b) => a.startSec - b.startSec);
      }
      emit();
    } else if (raw.event === "end-file") {
      const reason = (raw as { reason?: string }).reason?.toLowerCase();
      console.warn("[mpv] end-file", reason ?? "", "pos", snap.positionSec);
      if (reason === "stop" || reason === "quit" || reason === "redirect") return;
      if (Date.now() < suppressEndFileUntil) return;
      // Harbor Boost swaps video filters live; a reinit is not a playback failure.
      if (typeof window !== "undefined" && Date.now() < ((window as { __harborBoostQuietUntil?: number }).__harborBoostQuietUntil ?? 0)) return;
      if (reason && reason !== "eof") {
        snap.status = "error";
        snap.errorCode = "decode";
        snap.errorMessage = `mpv ended playback: ${reason}`;
      } else {
        snap.status = "ended";
      }
      emit();
    } else if (raw.event === "file-loaded") {
      snap.status = "playing";
      snap.errorCode = null;
      snap.errorMessage = null;
      emit();
    }
  };

  return {
    attach(h) {
      host = h;
      const embed = mpvOptions?.embed === true;
      const placeholder = document.createElement("div");
      placeholder.style.width = "100%";
      placeholder.style.height = "100%";
      if (embed) {
        placeholder.style.background = "transparent";
      } else {
        placeholder.style.background = "black";
        placeholder.style.display = "flex";
        placeholder.style.alignItems = "center";
        placeholder.style.justifyContent = "center";
        placeholder.style.color = "rgba(255,255,255,0.45)";
        placeholder.style.fontFamily = "Inter, system-ui, sans-serif";
        placeholder.style.fontSize = "13px";
        placeholder.textContent = t("mpv plays in its own window. Controls remain here.");
      }
      h.appendChild(placeholder);
    },
    detach() {
      if (host) {
        while (host.firstChild) host.removeChild(host.firstChild);
      }
      host = null;
    },
    async load(src: PlayerSource) {
      svpFilterFailed = false;
      logAudio = audioLogger();
      snap.status = "loading";
      snap.errorCode = null;
      snap.errorMessage = null;
      snap.source = { ...src };
      snap.audioTracks = [];
      snap.subtitleTracks = [];
      snap.subText = "";
      snap.subStartSec = 0;
      snap.positionSec = 0;
      snap.durationSec = 0;
      snap.fileBytes = null;
      snap.bufferedSec = 0;
      snap.hdrGamma = "";
      pendingTracks = {};
      urlByExternalFilename.clear();
      emit();
      if (!unlistenEvent) {
        unlistenEvent = await listen<MpvEvent>("mpv://event", (ev) => handleEvent(ev.payload));
      }
      if (!unlistenLog) {
        unlistenLog = await listen<string>("mpv://log", () => {});
      }
      try {
        const opts = mpvOptions ?? { anime4k: false, hdrToSdr: true };
        refusedAudioDevice = null;
        if (mpvStarted) {
          try {
            suppressEndFileUntil = Date.now() + 1500;
            await invoke("mpv_command", { cmd: ["stop"] });
            await applyHeaderProps(src.headers);
            const startAt =
              typeof src.startAtSec === "number" && src.startAtSec > 0 ? src.startAtSec : 0;
            const cmd: Array<string | number> = ["loadfile", src.url, "replace", 0, `start=${startAt}`];
            console.warn("[mpv] loadfile start=", startAt);
            await invoke("mpv_command", { cmd });
            for (const s of src.subtitles ?? []) {
              try {
                let url = s.url;
                if (/^https?:/i.test(url)) {
                  try {
                    url = await invoke<string>("sub_download", { url: s.url });
                  } catch {
                    /* fall back to remote URL */
                  }
                }
                await invoke("mpv_sub_add", {
                  url,
                  lang: s.lang ?? null,
                  title: null,
                  select: false,
                });
              } catch {
                /* noop */
              }
            }
            window.dispatchEvent(new Event("harbor:mpv-refresh-geom"));
            return;
          } catch (err) {
            console.warn("[mpv] loadfile reload failed, falling back to recreate", err);
            mpvStarted = false;
          }
        }
        audioFilters.reset();
        await invoke("mpv_start", {
          args: {
            url: src.url,
            startAtSec: src.startAtSec ?? null,
            subtitles: (src.subtitles ?? []).map((s) => ({ url: s.url, lang: s.lang ?? null })),
            anime4k: opts.anime4k,
            hdrToSdr: opts.hdrToSdr,
            embed: opts.embed === true,
            anime4kShaders: opts.anime4kShaders ?? [],
            d3d11Flip: opts.d3d11Flip === true,
            macEdr: opts.macEdr === true,
            isLive: src.isLive === true,
            headers: src.headers ?? null,
            extraOptions: opts.extraOptions || undefined,
          },
        });
        mpvStarted = true;
        if (awaitingDevice) awaitDevice();
        if (opts.embed) {
          await invoke("mpv_set_property", { name: "sub-visibility", value: false }).catch(() => {});
        }
        if (opts.embed && opts.getEmbedRect && geomTimer == null) {
          let lastRect: MpvRect | null = null;
          const tick = async () => {
            try {
              const r = await opts.getEmbedRect!();
              if (!r) return;
              if (
                lastRect &&
                lastRect.cssLeft === r.cssLeft &&
                lastRect.cssTop === r.cssTop &&
                lastRect.cssWidth === r.cssWidth &&
                lastRect.cssHeight === r.cssHeight &&
                lastRect.cssViewW === r.cssViewW &&
                lastRect.cssViewH === r.cssViewH
              ) {
                return;
              }
              lastRect = r;
              await invoke("mpv_set_geometry", { geom: r });
            } catch {}
          };
          tick();
          geomTimer = window.setInterval(() => {
            void tick();
          }, 250);
          geomKickHandler = () => {
            void tick();
            window.setTimeout(() => void tick(), 60);
            window.setTimeout(() => void tick(), 200);
            window.setTimeout(() => void tick(), 500);
            window.setTimeout(() => void tick(), 1000);
            window.setTimeout(() => void tick(), 1800);
          };
          geomForceHandler = () => {
            lastRect = null;
            geomKickHandler?.();
          };
          window.addEventListener("resize", geomKickHandler);
          window.addEventListener("harbor:mpv-refresh-geom", geomKickHandler);
          window.addEventListener("harbor:mpv-force-geom", geomForceHandler);
          if (host && typeof ResizeObserver !== "undefined") {
            try {
              geomResizeObserver = new ResizeObserver(() => void tick());
              geomResizeObserver.observe(host);
            } catch {
              /* noop */
            }
          }
          try {
            const { getCurrentWindow } = await import("@tauri-apps/api/window");
            const win = getCurrentWindow();
            const unResized = await win.onResized(() => geomKickHandler?.());
            const unMoved = await win.onMoved(() => geomKickHandler?.());
            geomTauriUnlisten.push(unResized, unMoved);
          } catch {
            /* noop */
          }
        }
      } catch (e) {
        snap.status = "error";
        snap.errorCode = "source";
        snap.errorMessage = e instanceof Error ? e.message : String(e);
        emit();
      }
    },
    async play() {
      await invoke("mpv_set_property", { name: "pause", value: false }).catch(() => {});
    },
    pause() {
      invoke("mpv_set_property", { name: "pause", value: true }).catch(() => {});
    },
    seek(sec) {
      console.warn("[mpv] seek", sec, "from", snap.positionSec, new Error().stack?.split("\n").slice(2, 5).join(" | "));
      snap.subText = "";
      snap.subStartSec = 0;
      emit();
      invoke("mpv_command", { cmd: ["seek", sec, "absolute", "exact"] }).catch(() => {});
    },
    frameStep(dir) {
      invoke("mpv_command", { cmd: [dir > 0 ? "frame-step" : "frame-back-step"] }).catch(() => {});
    },
    setVolume(v) {
      invoke("mpv_set_property", { name: "volume", value: Math.round(v * 100) }).catch(() => {});
    },
    setMuted(m) {
      invoke("mpv_set_property", { name: "mute", value: m }).catch(() => {});
    },
    setRate(r) {
      snap.rate = r;
      emit();
      invoke("mpv_set_property", { name: "speed", value: r }).catch(() => {});
    },
    setAudioTrack(id) {
      invoke("mpv_set_property", { name: "aid", value: Number(id) || id }).catch(() => {});
    },
    setSubtitleTrack(id) {
      if (id == null) {
        invoke("mpv_set_property", { name: "sid", value: "no" }).catch(() => {});
        snap.subText = "";
        snap.subStartSec = 0;
        emit();
      } else {
        invoke("mpv_set_property", { name: "sid", value: Number(id) || id }).catch(() => {});
        snap.subText = "";
        snap.subStartSec = 0;
        emit();
      }
    },
    setSubVisible(on) {
      invoke("mpv_set_property", { name: "sub-visibility", value: on }).catch(() => {});
    },
    setSubDelay(sec) {
      invoke("mpv_set_property", { name: "sub-delay", value: sec }).catch(() => {});
    },
    setAudioDelay(sec) {
      invoke("mpv_set_property", { name: "audio-delay", value: sec }).catch(() => {});
    },
    setPanscan(value) {
      const v = Math.max(0, Math.min(1, value));
      invoke("mpv_set_property", { name: "panscan", value: v }).catch(() => {});
    },
    setVideoZoom(log2) {
      invoke("mpv_set_property", { name: "video-zoom", value: log2 }).catch(() => {});
    },
    setAspectOverride(ratio) {
      invoke("mpv_set_property", { name: "video-aspect-override", value: ratio }).catch(() => {});
    },
    setStretch(on) {
      invoke("mpv_set_property", { name: "keepaspect", value: !on }).catch(() => {});
    },
    setVideoEq(name, value) {
      invoke("mpv_set_property", { name, value }).catch(() => {});
    },
    setAnime4kShaders(shaders) {
      const sep = typeof navigator !== "undefined" && navigator.userAgent.toLowerCase().includes("windows") ? ";" : ":";
      invoke("mpv_set_property", { name: "glsl-shaders", value: withSharpen(shaders.filter(Boolean)).join(sep) }).catch(() => {});
    },
    async addSubtitle(url, lang, title, select): Promise<boolean> {
      if (destroyed) return false;
      const file = snap.source; // another one can be open once the download is done
      let mpvUrl = url;
      if (/^https?:/i.test(url)) {
        const host = subHost(url);
        if (subHostBlocked(host)) return false;
        await subHostSpacing(host);
        if (destroyed) return false;
        try {
          mpvUrl = await invoke<string>("sub_download", { url });
        } catch (e) {
          const msg = String(e);
          if (/status 429/.test(msg)) {
            // Rate limited: back off from this host instead of hammering it.
            subHostCooldown.set(host, Date.now() + 60_000);
            console.warn("[mpv] sub_download rate-limited, pausing host for 60s", host);
            return false;
          }
          if (/status [45]\d\d/.test(msg)) {
            // mpv fetching the same URL would get the same HTTP error.
            console.warn("[mpv] sub_download failed", msg);
            return false;
          }
          console.warn("[mpv] sub_download failed, falling back to URL", e);
        }
      }
      if (destroyed || snap.source !== file) return false;
      urlByExternalFilename.set(mpvUrl, url);
      try {
        await invoke("mpv_sub_add", {
          url: mpvUrl,
          lang: lang ?? null,
          title: title ?? null,
          select: select ?? true,
        });
        return true;
      } catch (e) {
        console.warn("[mpv] sub-add failed", e);
        return false;
      }
    },
    getSelectedTrackCues() {
      return null;
    },
    getSelectedTrackUrl() {
      const sel = snap.subtitleTracks.find((t) => t.selected);
      if (!sel || !sel.external) return null;
      return sel.url ?? sel.externalFilename ?? null;
    },
    setAudioNormalize(on) {
      snap.audioNormalize = on;
      audioFilters.set({ normalize: on });
      emit();
    },
    setAudioProfile(profile) {
      audioFilters.set({ profile });
    },
    setAudioDevice(saved, picked) {
      if (picked) refusedAudioDevice = null;
      const { id, state } = knownAudioDevice(saved);
      if (state === "missing") {
        refusedAudioDevice = null;
        if (!awaitingDevice) awaitDevice();
      }
      const value = id === refusedAudioDevice ? "auto" : id;
      invoke("mpv_set_property", { name: "audio-device", value }).catch(() => {});
    },
    setMediaInfo(info) {
      invoke("mpv_set_property", { name: "force-media-title", value: info.title }).catch(() => {});
    },
    async screenshot(path) {
      try {
        const out = await invoke<string>("mpv_save_screenshot", { path });
        return { ok: true, path: out };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
    },
    setAbLoop(a, b) {
      invoke("mpv_set_property", { name: "ab-loop-a", value: a == null ? "no" : a }).catch(() => {});
      invoke("mpv_set_property", { name: "ab-loop-b", value: b == null ? "no" : b }).catch(() => {});
    },
    async requestPiP() {},
    async exitPiP() {},
    async requestFullscreen() {
      await invoke("mpv_set_property", { name: "fullscreen", value: true }).catch(() => {});
    },
    async exitFullscreen() {
      await invoke("mpv_set_property", { name: "fullscreen", value: false }).catch(() => {});
    },
    capabilities(): PlayerCapabilities {
      return {
        engine: "mpv",
        pictureInPicture: true,
        airplay: false,
        chromecast: true,
        hdrPassthrough: false,
        hardwareDecode: true,
      };
    },
    subscribe(l) {
      listeners.add(l);
      l(snap);
      return () => {
        listeners.delete(l);
      };
    },
    destroy() {
      destroyed = true;
      if (geomTimer != null) {
        window.clearInterval(geomTimer);
        geomTimer = null;
      }
      if (geomKickHandler) {
        window.removeEventListener("resize", geomKickHandler);
        window.removeEventListener("harbor:mpv-refresh-geom", geomKickHandler);
        geomKickHandler = null;
      }
      if (geomForceHandler) {
        window.removeEventListener("harbor:mpv-force-geom", geomForceHandler);
        geomForceHandler = null;
      }
      if (geomResizeObserver) {
        try {
          geomResizeObserver.disconnect();
        } catch {
          /* noop */
        }
        geomResizeObserver = null;
      }
      for (const u of geomTauriUnlisten) {
        try {
          u();
        } catch {
          /* noop */
        }
      }
      geomTauriUnlisten = [];
      mpvStarted = false;
      invoke("mpv_stop").catch(() => {});
      if (unlistenEvent) {
        unlistenEvent();
        unlistenEvent = null;
      }
      if (unlistenLog) {
        unlistenLog();
        unlistenLog = null;
      }
      if (host) {
        while (host.firstChild) host.removeChild(host.firstChild);
      }
      host = null;
      listeners.clear();
    },
  };
}
