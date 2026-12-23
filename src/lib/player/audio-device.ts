import { invoke } from "@tauri-apps/api/core";
import type { Settings } from "@/lib/settings/types";

/** `name` is the id mpv takes (`wasapi/{guid}`), `description` what a person reads. */
export type AudioDevice = { name: string; description: string };

/** The part of the settings that says where the sound should go. While the
 *  chosen device is not connected `audioDevice` is empty (system default) and
 *  `audioDeviceAway` holds its id, so the choice is taken up again on its return. */
export type SavedAudioDevice = Pick<Settings, "audioDevice" | "audioDeviceName" | "audioDeviceAway">;

export type ResolvedAudioDevice = {
  /** What to give mpv. */
  id: string;
  name: string;
  /** `unverified`: there was no device list to check the saved id against. */
  state: "default" | "found" | "missing" | "unverified";
};

const SYSTEM_DEFAULT = "auto";

function text(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function idOf(v: unknown): string {
  const id = text(v);
  return id === SYSTEM_DEFAULT ? "" : id;
}

export function hasChosenDevice(saved: SavedAudioDevice): boolean {
  return !!(idOf(saved.audioDevice) || idOf(saved.audioDeviceAway));
}

const driverOf = (id: string) => id.split("/", 1)[0];

/** Windows numbers a device it installs a second time: "Speakers (2- USB Audio)". */
function comparable(name: string): string {
  return name.replace(/\(\d+- /g, "(").replace(/\s+/g, " ").trim().toLowerCase();
}

/** The one device with this name; two devices with the same name are no match. */
function byName(name: string, devices: AudioDevice[]): AudioDevice | null {
  if (!name) return null;
  const same = devices.filter((d) => d.description === name);
  if (same.length > 0) return same.length === 1 ? same[0] : null;
  const alike = devices.filter((d) => comparable(d.description) === comparable(name));
  return alike.length === 1 ? alike[0] : null;
}

/** Checks the saved device against the connected ones. Ids change when Windows
 *  or the sound driver is installed again, so the name is tried next. */
export function resolveAudioDevice(saved: SavedAudioDevice, devices: AudioDevice[]): ResolvedAudioDevice {
  const chosen = idOf(saved.audioDevice);
  const id = chosen || idOf(saved.audioDeviceAway);
  const name = text(saved.audioDeviceName);
  if (!id) return { id: SYSTEM_DEFAULT, name: "", state: "default" };
  const connected = devices.filter((d) => idOf(d.name));
  const sameDriver = connected.filter((d) => driverOf(d.name) === driverOf(id));
  const match =
    connected.find((d) => d.name === id) ??
    byName(name, sameDriver.length > 0 ? sameDriver : connected);
  if (match) return { id: match.name, name: match.description, state: "found" };
  // A list without any device of this kind says nothing about this one.
  if (chosen && sameDriver.length === 0) return { id, name, state: "unverified" };
  return { id: SYSTEM_DEFAULT, name, state: "missing" };
}

/** What to change in the settings after a check, or null when they are right. */
export function audioDevicePatch(saved: SavedAudioDevice, found: ResolvedAudioDevice): SavedAudioDevice | null {
  const chosen = idOf(saved.audioDevice);
  if (found.state === "found") {
    const right =
      chosen === found.id && text(saved.audioDeviceName) === found.name && !idOf(saved.audioDeviceAway);
    return right ? null : { audioDevice: found.id, audioDeviceName: found.name, audioDeviceAway: "" };
  }
  if (found.state === "missing" && chosen) {
    return { audioDevice: "", audioDeviceName: found.name, audioDeviceAway: chosen };
  }
  return null;
}

let connected: AudioDevice[] = [];
let listing: Promise<AudioDevice[]> | null = null;

/** Asks for the devices connected right now; an empty list when that fails. */
export function listAudioDevices(): Promise<AudioDevice[]> {
  listing ??= invoke<AudioDevice[]>("mpv_audio_devices")
    .then((list) => (Array.isArray(list) ? list.filter((d) => idOf(d?.name)) : []))
    .catch(() => [])
    .then((list) => {
      connected = list;
      listing = null;
      return list;
    });
  return listing;
}

/** Fetches the device list before the first playback, for those who chose a
 *  device. Never holds playback back for longer than `maxWaitMs`. */
export async function prepareAudioDevice(saved: SavedAudioDevice, maxWaitMs = 600): Promise<void> {
  if (!hasChosenDevice(saved) || connected.length > 0) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    listAudioDevices(),
    new Promise((done) => {
      timer = setTimeout(done, maxWaitMs);
    }),
  ]);
  clearTimeout(timer);
}

const PICKED = "harbor:audio-device-picked";

/** Call when a person picks a device. Picking the one that is already set leaves
 *  the settings as they are, but still means: try it again. */
export function announceDevicePick(saved: SavedAudioDevice): void {
  window.dispatchEvent(new CustomEvent<SavedAudioDevice>(PICKED, { detail: saved }));
}

export function onDevicePick(listener: (saved: SavedAudioDevice) => void): () => void {
  const handler = (e: Event) => listener((e as CustomEvent<SavedAudioDevice>).detail);
  window.addEventListener(PICKED, handler);
  return () => window.removeEventListener(PICKED, handler);
}

/** The chosen device, checked against the last known list. */
export function knownAudioDevice(saved: SavedAudioDevice): ResolvedAudioDevice {
  return resolveAudioDevice(saved, connected);
}

/** The value for mpv's `audio-device`. */
export function audioDeviceForMpv(saved: SavedAudioDevice): string {
  return knownAudioDevice(saved).id;
}
