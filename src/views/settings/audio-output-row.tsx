import { invoke } from "@tauri-apps/api/core";
import { AlertTriangle, Check, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Dropdown } from "@/components/dropdown";
import { useT } from "@/lib/i18n";
import {
  announceDevicePick,
  audioDeviceForMpv,
  listAudioDevices,
  resolveAudioDevice,
  type AudioDevice,
  type SavedAudioDevice,
} from "@/lib/player/audio-device";
import { mergeMpvOptions } from "@/lib/player/mpv-tuning";
import { useSettings } from "@/lib/settings";

type ToneResult = { played: boolean; mixerMuted: boolean; error: string | null };
type Tone = "idle" | "playing" | "played" | "muted" | "failed";

/** Settings, Audio: where the sound goes, what is really in use, and a tone to hear it. */
export function AudioOutputRow() {
  const t = useT();
  const { settings, update } = useSettings();
  const [devices, setDevices] = useState<AudioDevice[] | null>(null);
  const [defaultName, setDefaultName] = useState<string | null>(null);
  const [tone, setTone] = useState<Tone>("idle");

  const refresh = useCallback(() => {
    void listAudioDevices().then(setDevices);
    void invoke<string | null>("mpv_audio_default_device").then(setDefaultName, () => {});
  }, []);
  useEffect(() => {
    refresh();
    // Devices come and go while the window is in the background.
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  // Only shown here; the player corrects the setting when it next plays. This
  // page would present the correction as an edit the viewer has yet to save.
  const found = resolveAudioDevice(settings, devices ?? []);
  const current = found.id === "auto" ? "" : found.id;

  const choose = (id: string) => {
    setTone("idle");
    const device = devices?.find((d) => d.name === id);
    const picked: SavedAudioDevice = {
      audioDevice: id,
      audioDeviceName: device?.description ?? "",
      audioDeviceAway: "",
    };
    update(picked);
    announceDevicePick(picked);
  };

  const playTone = async (unmute = false) => {
    setTone("playing");
    try {
      const r = await invoke<ToneResult>("mpv_audio_test", {
        device: audioDeviceForMpv(settings),
        options: mergeMpvOptions(settings, false) ?? "",
        unmute,
      });
      setTone(!r.played ? "failed" : r.mixerMuted ? "muted" : "played");
      if (r.error) console.warn("[player] audio test:", r.error);
    } catch (e) {
      console.warn("[player] audio test:", String(e));
      setTone("failed");
    }
  };

  const systemDefault = t("System default");
  const options = [
    { value: "", label: systemDefault },
    ...(devices ?? []).map((d) => ({ value: d.name, label: d.description || d.name })),
  ];
  // Without a device list the saved choice cannot be checked, only shown.
  const unverifiedName = found.name || t("Saved device");
  if (found.state === "unverified") options.push({ value: current, label: unverifiedName });
  const inUse = found.state === "found" ? found.name : found.state === "unverified" ? unverifiedName : defaultName;

  return (
    <div className="flex flex-col gap-3 border-t border-edge-soft pt-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
          <span className="text-[15px] font-medium text-ink">{t("Output device")}</span>
          <span className="text-[14px] leading-relaxed text-ink-subtle">
            {t("Send audio to specific speakers, headphones or a receiver. System default follows Windows.")}
          </span>
        </div>
        <Dropdown value={current} options={options} onChange={choose} aria-label={t("Output device")} className="w-72 max-w-full shrink-0" />
      </div>

      {found.state === "missing" && devices && (
        <Note icon={<AlertTriangle size={18} strokeWidth={2.1} className="text-amber-300" />} tone="warn">
          <span className="min-w-0 flex-1 basis-64">
            {found.name
              ? t("“{name}” isn't connected right now. The sound comes from the system default and goes back to it once it's connected.", {
                  name: found.name,
                })
              : t("The device you picked before no longer exists, which happens after a Windows or driver update. The sound comes from the system default; pick another device if you want one.")}
          </span>
          <NoteButton onClick={() => choose("")}>{t("Stay on system default")}</NoteButton>
        </Note>
      )}

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <span className="min-w-0 flex-1 basis-64 text-[14px] leading-relaxed text-ink-muted">
          {devices === null ? t("Detecting devices...") : t("Playing through: {name}", { name: inUse || systemDefault })}
        </span>
        <button
          type="button"
          onClick={() => void playTone()}
          disabled={tone === "playing"}
          className="flex h-11 shrink-0 items-center gap-2 rounded-xl border border-edge bg-raised px-4 text-[15px] font-medium text-ink transition-colors hover:border-ink disabled:opacity-60"
        >
          <Volume2 size={18} strokeWidth={2} />
          {tone === "playing" ? t("Playing the tone…") : t("Test sound")}
        </button>
      </div>

      <div aria-live="polite">
        {tone === "played" && (
          <Note icon={<Check size={18} strokeWidth={2.4} className="text-emerald-400" />}>
            <span>{t("The tone played. If you didn't hear it, turn up the speaker or pick another device from the list.")}</span>
          </Note>
        )}
        {tone === "muted" && (
          <Note icon={<VolumeX size={18} strokeWidth={2.1} className="text-amber-300" />} tone="warn">
            <span className="min-w-0 flex-1 basis-64">{t("Harbor is muted in the Windows volume mixer, so nothing can be heard.")}</span>
            <NoteButton onClick={() => void playTone(true)}>{t("Unmute and test again")}</NoteButton>
          </Note>
        )}
        {tone === "failed" && (
          <Note icon={<AlertTriangle size={18} strokeWidth={2.1} className="text-amber-300" />} tone="warn">
            <span>{t("This device didn't open. Check that it's connected and no other program holds it, or pick another device.")}</span>
          </Note>
        )}
      </div>
    </div>
  );
}

function Note({ icon, tone, children }: { icon: ReactNode; tone?: "warn"; children: ReactNode }) {
  return (
    <div
      className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-[14px] leading-relaxed text-ink ${
        tone === "warn" ? "border-amber-400/40 bg-amber-400/10" : "border-edge-soft bg-canvas/40"
      }`}
    >
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2">{children}</div>
    </div>
  );
}

function NoteButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-10 shrink-0 rounded-lg border border-edge bg-raised px-3.5 text-[14px] font-medium text-ink transition-colors hover:border-ink"
    >
      {children}
    </button>
  );
}
