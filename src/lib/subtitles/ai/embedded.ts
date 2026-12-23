/** Lines of a subtitle built into the video, read only around the viewer. */
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { Feed } from "./engine";
import type { RawCue } from "./lines";
import { readUntil, type Span } from "./window";

/** Read on when less than this is known in front of the viewer. */
const KEEP_AHEAD_SEC = 9 * 60;
const READ_AHEAD_SEC = 15 * 60;
/** A line may have begun just before the viewer's position. */
const BACK_SEC = 10;
/** Jumping this far past what a running read has reached is faster with a new one. */
const NEAR_SEC = 45;
const RETRY_MS = [3_000, 10_000, 30_000, 60_000];

export type LinesMessage = {
  id: string;
  cues: RawCue[];
  upTo: number | null;
  done: "limit" | "eof" | null;
  error: string | null;
};

export type Reader = {
  start(id: string, from: number, until: number): Promise<void>;
  stop(id: string): void;
  /** Returns how to stop listening. */
  onLines(cb: (m: LinesMessage) => void): () => void;
};

export function playerReader(source: string, streamIndex: number, headers?: Record<string, string>): Reader {
  return {
    start: (id, fromSec, untilSec) =>
      invoke("subtitle_stream_start", { id, source, streamIndex, headers: headers ?? null, fromSec, untilSec }),
    stop: (id) => void invoke("subtitle_stream_stop", { id }).catch(() => {}),
    onLines(cb) {
      const off = listen<LinesMessage>("subs://lines", (e) => cb(e.payload));
      return () => void off.then((f) => f()).catch(() => {});
    },
  };
}

export type EmbeddedEvents = {
  add(cues: RawCue[], from: number, to: number): void;
  /** Nothing could be read at all: use another subtitle. */
  failed(reason: string): void;
};

/** Also different from those before the interface was reloaded: a stopped number
 *  would never start again. */
let nextId = Date.now();

export function embeddedFeed(reader: Reader, events: EmbeddedEvents, now: () => number = Date.now): Feed {
  let job: { id: string; from: number; reached: number; until: number } | null = null;
  let everRead = false;
  let errors = 0;
  let restUntil = 0;
  let stopped = false;

  const off = reader.onLines((m) => {
    if (stopped || !job || m.id !== job.id) return;
    if (m.error != null) {
      job = null;
      failure(m.error);
      return;
    }
    const to = m.done === "eof" ? Infinity : m.done === "limit" ? job.until : (m.upTo ?? job.reached);
    const from = job.from;
    job.reached = Math.max(job.reached, to);
    if (m.done) job = null;
    if (to > from) {
      everRead = true;
      errors = 0;
    }
    events.add(m.cues, from, to);
  });

  function failure(reason: string) {
    if (!everRead) {
      stop();
      events.failed(reason);
      return;
    }
    restUntil = now() + RETRY_MS[Math.min(errors++, RETRY_MS.length - 1)];
  }

  function halt() {
    if (job) reader.stop(job.id);
    job = null;
  }

  function stop() {
    if (stopped) return;
    halt();
    stopped = true;
    off();
  }

  return {
    follow(pos: number, spans: Span[]) {
      if (stopped || now() < restUntil) return;
      const known = readUntil(spans, pos);
      if (known >= pos + KEEP_AHEAD_SEC) return;
      if (job && job.from <= known + 0.5 && known <= Math.max(job.reached, job.from) + NEAR_SEC) return;
      halt();
      const from = Math.max(0, known > pos ? known : pos - BACK_SEC);
      const next = { id: `subs-${nextId++}`, from, reached: from, until: pos + READ_AHEAD_SEC };
      job = next;
      reader.start(next.id, next.from, next.until).catch((e) => {
        if (job !== next) return;
        job = null;
        failure(String(e).slice(0, 120));
      });
    },
    pause: halt,
    stop,
  };
}
