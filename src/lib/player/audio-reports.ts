/** What the player found out about its own sound, from the watch in Rust
 *  (`mpv_audio.rs`) or from setting up the filters. */
export type AudioReport =
  | { state: "recovered"; steps: string[]; device: string | null }
  | { state: "lost" }
  | { state: "undecodable" }
  | { state: "mixer-muted" }
  | { state: "filters-dropped" };

const EVENT = "harbor:audio-report";

export function announceAudio(report: AudioReport): void {
  const detail =
    report.state === "recovered" ? `${report.steps.join(", ")} ${report.device ?? ""}`.trim() : "";
  console.warn("[mpv] audio", report.state, detail);
  window.dispatchEvent(new CustomEvent<AudioReport>(EVENT, { detail: report }));
}

export function onAudioReport(listener: (report: AudioReport) => void): () => void {
  const handler = (e: Event) => listener((e as CustomEvent<AudioReport>).detail);
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}

const MAX_LINES = 60;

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
    const line = `${prefix}: ${text.trim()}`;
    if (seen.has(line) || seen.size >= MAX_LINES) return;
    seen.add(line);
    console.warn("[mpv]", level, line);
  };
}
