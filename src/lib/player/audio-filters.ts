import { invoke } from "@tauri-apps/api/core";
import { announceAudio } from "./audio-reports";

const NORMALIZE = "dynaudnorm=f=500:g=31:p=0.9:m=4";
const LIMITER = "lavfi=[alimiter=limit=0.97]";
const PROFILES: Record<string, string> = {
  bass: "lavfi=[bass=g=7:f=110:w=0.6]",
  voice: "lavfi=[equalizer=f=300:t=q:w=1:g=-3,equalizer=f=2800:t=q:w=1:g=5]",
  "bass-reduce": "lavfi=[bass=g=-8:f=110:w=0.6]",
  night: "lavfi=[acompressor=ratio=3:threshold=-20dB:attack=20:release=300:makeup=4dB]",
};

type Wanted = { normalize: boolean; profile: string };

/** The loudness and sound profile filters of one mpv. A filter mpv cannot build
 *  is left out for the rest of the playback instead of costing the sound. */
export function createAudioFilters() {
  const wanted: Wanted = { normalize: false, profile: "off" };
  let refused = new Set<string>();
  let current = "";
  let secondChance = true;
  let queue: Promise<void> = Promise.resolve();

  /** False when mpv refuses the chain; throws when there is no mpv to ask. */
  const send = async (chain: string): Promise<boolean> => {
    try {
      await invoke("mpv_command", { cmd: ["af", "set", chain] });
      current = chain;
      return true;
    } catch (e) {
      if (String(e).includes("mpv_command rc=")) return false;
      throw e;
    }
  };

  const sync = async () => {
    const filters = [wanted.normalize ? NORMALIZE : "", PROFILES[wanted.profile] ?? ""].filter(
      (f) => f && !refused.has(f),
    );
    if (filters.length > 0 && !refused.has(LIMITER)) filters.push(LIMITER);
    const chain = filters.join(",");
    if (chain === current || (await send(chain))) return;
    const kept: string[] = [];
    for (const filter of filters) {
      if (await send([...kept, filter].join(","))) kept.push(filter);
      else refused.add(filter);
    }
    if (kept.every((f) => f === LIMITER)) await send("");
    announceAudio({ state: "filters-dropped" });
  };

  const apply = () => {
    queue = queue.then(sync).catch(() => {});
  };

  return {
    set(change: Partial<Wanted>) {
      Object.assign(wanted, change);
      apply();
    },
    /** The whole chain had to go to get the sound back. mpv only checks a chain
     *  while sound is playing, so now it can say which filter is to blame. */
    onCleared() {
      const ours = current !== "";
      current = "";
      if (ours && secondChance) {
        secondChance = false;
        apply();
        return;
      }
      if (ours) refused = new Set([NORMALIZE, LIMITER, ...Object.values(PROFILES)]);
      announceAudio({ state: "filters-dropped" });
    },
    /** A new mpv starts without filters. */
    reset() {
      refused = new Set();
      secondChance = true;
      current = "";
    },
  };
}
