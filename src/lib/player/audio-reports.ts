/** What the player found out about its own sound, from the watch in Rust
 *  (`mpv_audio.rs`) or from setting up the filters. */
export type AudioReport =
  | { state: "recovered"; steps: string[]; device: string | null }
  | { state: "lost" }
  | { state: "undecodable" }
  | { state: "mixer-muted" }
  | { state: "filters-dropped" }
  /** Devices came or went while the chosen one was not in use. */
  | { state: "devices-changed" };

const EVENT = "harbor:audio-report";

export function announceAudio(report: AudioReport): void {
  console.warn("[mpv] audio", report.state, report.state === "recovered" ? report.steps.join(", ") : "");
  window.dispatchEvent(new CustomEvent<AudioReport>(EVENT, { detail: report }));
}

export function onAudioReport(listener: (report: AudioReport) => void): () => void {
  const handler = (e: Event) => listener((e as CustomEvent<AudioReport>).detail);
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}

const MAX_LINES = 60;

/** People send the log to others, and many devices carry their owner's name.
 *  Error numbers are kept. */
function withoutDevice(text: string): string {
  if (!/device|\{[0-9a-f]/i.test(text)) return text;
  const at = text.search(/['"\u2018\u201c:({[]/);
  if (at < 0) return text;
  return [text.slice(0, at).trim(), "…", ...(text.slice(at).match(/\b0x[0-9a-f]{8}\b/gi) ?? [])].join(" ").trim();
}

/** Copies what mpv says about sound (output, decoder, filters) to the player
 *  log: each line once, and no more than a screenful per file. */
export function audioLogger(): (prefix: string, level: string, text: string) => void {
  const seen = new Set<string>();
  return (prefix, level, text) => {
    const problem = level === "fatal" || level === "error" || level === "warn";
    const about =
      /^(ao|ad|af|ffmpeg\/audio|lavfi|user_filter_wrapper)(\/|$)/.test(prefix) ||
      (prefix === "cplayer" && (text.startsWith("AO:") || (problem && /audio/i.test(text))));
    if (!about) return;
    const line = `${prefix}: ${/^(ao|cplayer)/.test(prefix) ? withoutDevice(text.trim()) : text.trim()}`;
    if (seen.has(line) || seen.size >= MAX_LINES) return;
    seen.add(line);
    console.warn("[mpv]", level, line);
  };
}
