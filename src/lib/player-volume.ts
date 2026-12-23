const STORAGE_KEY = "harbor.player.volume.v1";

export type PlayerVolumePrefs = {
  volume: number;
  muted: boolean;
};

type Stored = PlayerVolumePrefs & {
  /** The last volume that could be heard. */
  audible: number;
};

const MAX = 6;
/** One step of the volume keys; anything below is as good as silent. */
const AUDIBLE = 0.05;

const DEFAULT: Stored = { volume: 1, muted: false, audible: 1 };

const inRange = (v: unknown): v is number => typeof v === "number" && v >= 0 && v <= MAX;
const isAudible = (v: unknown): v is number => inRange(v) && v >= AUDIBLE - 1e-6;

function readStored(): Stored {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT;
    const parsed = JSON.parse(raw) as Partial<Stored> | null;
    const volume = inRange(parsed?.volume) ? parsed.volume : DEFAULT.volume;
    const audible = isAudible(volume) ? volume : isAudible(parsed?.audible) ? parsed.audible : DEFAULT.audible;
    return { volume, muted: parsed?.muted === true, audible };
  } catch {
    return DEFAULT;
  }
}

function store(next: Stored): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

let restored = false;

/** The volume to start playback with. Mute and zero volume last from one episode
 *  to the next, but not from one run of Harbor to the next: the first playback
 *  after a start is always heard, at the last volume that could be. */
export function readPlayerVolume(): PlayerVolumePrefs {
  const stored = readStored();
  if (!restored) {
    restored = true;
    if (stored.muted || !isAudible(stored.volume)) {
      const heard = { volume: stored.audible, muted: false, audible: stored.audible };
      store(heard);
      return { volume: heard.volume, muted: false };
    }
  }
  return { volume: stored.volume, muted: stored.muted };
}

export function writePlayerVolume(prefs: Partial<PlayerVolumePrefs>): void {
  const prev = readStored();
  const volume = inRange(prefs.volume) ? prefs.volume : prev.volume;
  store({
    volume,
    muted: typeof prefs.muted === "boolean" ? prefs.muted : prev.muted,
    audible: isAudible(volume) ? volume : prev.audible,
  });
}
