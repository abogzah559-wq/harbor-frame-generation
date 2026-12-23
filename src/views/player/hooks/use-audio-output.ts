import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { t } from "@/lib/i18n";
import {
  audioDevicePatch,
  hasChosenDevice,
  listAudioDevices,
  onDevicePick,
  resolveAudioDevice,
} from "@/lib/player/audio-device";
import { onAudioReport } from "@/lib/player/audio-reports";
import type { PlayerBridge, PlayerSnapshot } from "@/lib/player/bridge";
import { useSettings, type Settings } from "@/lib/settings";
import type { PlayerSrc } from "@/lib/view";

const NOTICE_MS = 8000;

type Notice = { key: string; text: string };

/** Sends the sound to the chosen device while it is connected and to the system
 *  default while it is not, and returns what the viewer should know about it. */
export function useAudioOutput(params: {
  bridgeRef: RefObject<PlayerBridge | null>;
  bridgeReady: boolean;
  src: PlayerSrc;
  snap: PlayerSnapshot;
  engine: "html5" | "mpv";
  settings: Settings;
}): string | null {
  const { bridgeRef, bridgeReady, src, snap, engine, settings } = params;
  const { update } = useSettings();
  const { audioDevice, audioDeviceName, audioDeviceAway } = settings;
  const [notice, setNotice] = useState<Notice | null>(null);
  const [deviceChanges, setDeviceChanges] = useState(0);
  const toldRef = useRef(new Set<string>());

  const tell = useCallback((key: string, text: string) => {
    if (toldRef.current.has(key)) return;
    toldRef.current.add(key);
    setNotice({ key, text });
  }, []);

  useEffect(() => {
    toldRef.current.clear();
    setNotice(null);
  }, [src.url]);

  useEffect(() => {
    if (engine !== "mpv" || !bridgeReady) return;
    const saved = { audioDevice, audioDeviceName, audioDeviceAway };
    bridgeRef.current?.setAudioDevice?.(saved);
  }, [engine, bridgeReady, src.url, audioDevice, audioDeviceName, audioDeviceAway, bridgeRef]);

  useEffect(() => {
    if (engine !== "mpv" || !bridgeReady) return;
    const saved = { audioDevice, audioDeviceName, audioDeviceAway };
    if (!hasChosenDevice(saved)) return;
    let cancelled = false;
    void listAudioDevices().then((devices) => {
      if (cancelled) return;
      const found = resolveAudioDevice(saved, devices);
      const patch = audioDevicePatch(saved, found);
      if (!patch) return;
      if (found.state === "missing") {
        console.warn("[player] audio device not connected, using the system default");
        tell(
          "device",
          audioDeviceName
            ? t("“{name}” isn't connected, so the sound now comes from the system default.", { name: audioDeviceName })
            : t("The saved audio device no longer exists, so the sound now comes from the system default."),
        );
      } else if (audioDevice !== found.id) {
        console.warn("[player] audio device connected again, using it");
      }
      update(patch);
    });
    return () => {
      cancelled = true;
    };
  }, [engine, bridgeReady, src.url, audioDevice, audioDeviceName, audioDeviceAway, deviceChanges, tell, update]);

  useEffect(
    () =>
      onDevicePick((saved) => {
        toldRef.current.delete("device");
        bridgeRef.current?.setAudioDevice?.(saved, true);
      }),
    [bridgeRef],
  );

  useEffect(
    () =>
      onAudioReport((report) => {
        if (report.state === "devices-changed") {
          setDeviceChanges((n) => n + 1);
        } else if (report.state === "recovered") {
          if (report.steps.includes("default-device")) {
            tell("device", t("The chosen audio device didn't open, so the sound now comes from the system default."));
          }
        } else if (report.state === "filters-dropped") {
          tell("filters", t("A sound effect didn't work and was turned off so the sound keeps playing."));
        } else if (report.state === "lost") {
          tell("lost", t("No sound: no audio device could be opened. Check that your speakers or headphones are connected."));
        } else if (report.state === "undecodable") {
          tell("undecodable", t("This audio track can't be played. Try another audio track or source."));
        } else if (report.state === "mixer-muted") {
          tell("mixer", t("Harbor is muted in the Windows volume mixer. Settings, then Output device, can unmute it."));
        }
      }),
    [tell],
  );

  // The loading screen covers the player until the picture is there.
  const covered =
    snap.status === "loading" || snap.status === "idle" || (snap.durationSec <= 0 && snap.videoWidth <= 0);
  useEffect(() => {
    if (!notice || covered) return;
    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [notice, covered]);

  return covered ? null : (notice?.text ?? null);
}
