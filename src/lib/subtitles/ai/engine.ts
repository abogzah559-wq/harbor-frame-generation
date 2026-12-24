/**
 * Keeps the lines around the viewer in Arabic: the next few at once with
 * Google, then blocks of minutes with Gemini (or Google when there is no key
 * or Gemini fails). Knows nothing about the player; see session.ts.
 */
import { addUsage, GeminiError, MAX_NAMES, noUsage, type Gemini, type Usage } from "./gemini";
import type { Google } from "./google";
import { dialogueOf, hasArabicLetters, joinSpeakers, needsNoTranslation, type RawCue } from "./lines";
import { addSpan, nextBlock, quickLines, readUntil, readyAhead, type Level, type PlanLine, type Span } from "./window";

export type ArabicCue = { start: number; end: number; text: string };

/** What is kept on disk. Lines are stored by their original text, so they fit
 *  the same episode from any server and any subtitle with the same wording. */
export type Saved = {
  v: 1;
  lines: Record<string, [arabic: string, level: Level]>;
  names: [string, string][];
  usage: Usage;
};

export type Problem = "bad-key" | "quota" | "gemini-busy" | "google-busy";

export type EngineStatus = {
  phase: "reading" | "translating" | "ready" | "waiting";
  engine: "gemini" | "google";
  problem: Problem | null;
  usage: Usage;
  /** How much of the next minutes is done, 0 to 1. */
  progress: number;
  /** The next lines have the best Arabic they will get: Gemini's. */
  fine: boolean;
};

/** Reads more of the file as the viewer moves. */
export type Feed = {
  follow(pos: number, spans: Span[]): void;
  pause(): void;
  stop(): void;
};

export type EngineDeps = {
  now(): number;
  position(): number;
  playing(): boolean;
  google: Google;
  gemini: Gemini | null;
  publish(cues: ArabicCue[]): void;
  status(s: EngineStatus): void;
  save(data: Saved): void;
  log(message: string): void;
};

type Line = { start: number; end: number; units: string[] };
type Entry = { ar: string; level: Level };

/** Nothing is sent once playback has been stopped for this long. */
export const IDLE_MS = 2 * 60_000;
const MAX_BLOCKS = 2;
const FEW_LINES = 12;
const WAIT_FEW_MS = 5_000;
const WAIT_ANY_MS = 14_000;
const MAX_TRIES = 2;
const SMALL_BLOCK = 30;
/** Gemini's lines take the place of a ready Arabic subtitle with this much ahead. */
const FINE_SEC = 45;

export class ArabicEngine {
  feed: Feed | null = null;
  private active = true;
  private raw = new Map<string, RawCue & { units: string[] }>();
  private lines: Line[] = [];
  private spans: Span[] = [];
  private known = new Map<string, Entry>();
  private names = new Map<string, string>();
  private usage: Usage;
  private quickAsked = new Set<string>();
  private blockAsked = new Set<string>();
  /** Failed attempts per text and translator. */
  private googleTries = new Map<string, number>();
  private geminiTries = new Map<string, number>();
  private blocks = 0;
  private blockSince: number | null = null;
  private blockLines: number | undefined;
  private keyRefused = false;
  private geminiRest = 0;
  private geminiFails = 0;
  private geminiProblem: Problem | null = null;
  private lastMoving: number;
  private stopped = false;
  private shift: ((sec: number) => number) | null = null;
  private firstShown = false;
  private readonly born: number;
  /** Of the original lines, for Google; it guesses badly on short ones. */
  private lang = "auto";

  constructor(
    private deps: EngineDeps,
    private title: string,
    saved: Saved | null,
    /** False until it is known that no Arabic subtitle is coming: saves tokens. */
    public geminiAllowed = true,
  ) {
    this.born = this.lastMoving = deps.now();
    this.usage = saved?.usage ?? noUsage;
    for (const [text, [ar, level]] of Object.entries(saved?.lines ?? {})) this.known.set(text, { ar, level });
    for (const [a, b] of saved?.names ?? []) this.names.set(a, b);
  }

  /** Lines read from the subtitle; everything between `from` and `to` is now known. */
  add(cues: RawCue[], from: number, to: number): void {
    for (const c of cues) {
      const key = `${c.start.toFixed(2)}|${c.text}`;
      if (this.raw.has(key)) continue;
      const units = dialogueOf(c.text, c.style);
      if (units.length === 0) continue;
      this.raw.set(key, { ...c, units });
      for (const u of units) {
        if (!this.known.has(u) && needsNoTranslation(u)) this.known.set(u, { ar: u, level: 2 });
      }
    }
    this.spans = addSpan(this.spans, from, to);
    if (cues.length > 0) {
      this.arrange();
      this.show();
    }
    this.tick();
  }

  /** Off while another subtitle is on screen: nothing is read or sent. */
  setActive(on: boolean): void {
    if (this.active === on) return;
    this.active = on;
    if (on) {
      this.lastMoving = this.deps.now();
      this.tick();
    } else this.feed?.pause();
  }

  setLanguage(lang: string): void {
    this.lang = lang;
  }

  /** Corrects the timing of the source subtitle. */
  retime(shift: (sec: number) => number): void {
    this.shift = shift;
    this.arrange();
    this.show();
  }

  private arrange(): void {
    const at = this.shift ?? ((t: number) => t);
    const sorted = [...this.raw.values()]
      .map((c) => ({ start: at(c.start), end: at(c.end), units: c.units }))
      .sort((a, b) => a.start - b.start || a.end - b.end);
    // The same words again without a gap: one line cut into pieces, or drawn twice.
    const out: Line[] = [];
    for (const l of sorted) {
      const twin = out.slice(-3).find((p) => l.start <= p.end + 0.15 && p.units.join("\n") === l.units.join("\n"));
      if (twin) twin.end = Math.max(twin.end, l.end);
      else out.push(l);
    }
    this.lines = out;
  }

  private geminiUsable(): boolean {
    return !!this.deps.gemini && !this.keyRefused && this.deps.now() >= this.geminiRest;
  }

  /** Gemini has had its chances with this text. */
  private givenUp(unit: string): boolean {
    return (this.geminiTries.get(unit) ?? 0) >= MAX_TRIES;
  }

  private levelOf(unit: string): Level {
    const level = this.known.get(unit)?.level ?? 0;
    return level === 1 && this.givenUp(unit) ? 2 : level;
  }

  private plan(): PlanLine[] {
    return this.lines.map((l) => {
      let level: Level = 2;
      for (const u of l.units) level = Math.min(level, this.levelOf(u)) as Level;
      const missing = l.units.filter((u) => this.levelOf(u) < 2);
      return {
        start: l.start,
        end: l.end,
        level,
        quickAsked: missing.length > 0 && missing.every((u) => this.quickAsked.has(u)),
        blockAsked: missing.length > 0 && missing.every((u) => this.blockAsked.has(u) || this.givenUp(u)),
      };
    });
  }

  /** Called often: sends whatever is due. */
  tick(): void {
    if (this.stopped || !this.active) return;
    const now = this.deps.now();
    if (this.deps.playing()) this.lastMoving = now;
    if (now - this.lastMoving > IDLE_MS) {
      this.feed?.pause();
      return;
    }
    const pos = this.deps.position();
    this.feed?.follow(pos, this.spans);

    const plan = this.plan();
    const urgent = quickLines(plan, pos);
    if (urgent.length > 0 && this.deps.google.restingMs() === 0) {
      void this.askGoogle(this.missing(urgent, 1), this.quickAsked);
    }
    this.sendBlock(plan, pos, urgent.length > 0 && this.deps.google.restingMs() > 0);
    this.report();
  }

  private sendBlock(plan: PlanLine[], pos: number, urgent: boolean): void {
    if (this.blocks >= MAX_BLOCKS) return;
    const gemini = this.geminiUsable();
    if (gemini && !this.geminiAllowed && !urgent) return;
    const want: Level = gemini ? 2 : 1;
    if (want === 1 && this.deps.google.restingMs() > 0) return;
    const knownTo = readUntil(this.spans, pos);
    const now = this.deps.now();
    let block = nextBlock(plan, pos, want, knownTo, urgent, this.blockLines);
    if (!block) {
      // Lines still being read: do not wait for all of them forever.
      const part = nextBlock(plan, pos, want, knownTo, true, this.blockLines);
      if (!part) {
        this.blockSince = null;
        return;
      }
      this.blockSince ??= now;
      const waited = now - this.blockSince;
      if (waited < WAIT_ANY_MS && (waited < WAIT_FEW_MS || part.lines.length < FEW_LINES)) return;
      block = part;
    }
    this.blockSince = null;
    const units = this.missing(block.lines, want);
    if (units.length === 0) return;
    this.blocks++;
    const done = () => {
      this.blocks--;
      this.tick();
    };
    if (gemini) void this.askGemini(units, block.lines[0]).finally(done);
    else void this.askGoogle(units, this.blockAsked).finally(done);
  }

  private missing(lines: number[], want: Level): string[] {
    const out = new Set<string>();
    for (const i of lines) {
      for (const u of this.lines[i].units) {
        if (this.levelOf(u) >= want || this.blockAsked.has(u)) continue;
        if (want === 1 ? !this.quickAsked.has(u) : !this.givenUp(u)) out.add(u);
      }
    }
    return [...out];
  }

  private async askGoogle(units: string[], asked: Set<string>, wanted = () => this.active && !this.stopped): Promise<void> {
    if (units.length === 0) return;
    for (const u of units) asked.add(u);
    const begun = this.deps.now();
    const out = await this.deps.google.translate(units, this.lang, wanted).catch(() => null);
    for (const u of units) asked.delete(u);
    if (this.stopped) return;
    if (out) {
      units.forEach((u, i) => {
        const tries = (this.googleTries.get(u) ?? 0) + 1;
        if (out[i] != null) this.learn(u, out[i]!, 1);
        else if (!wanted()) return; // it may never have been sent
        else if (tries >= MAX_TRIES) this.learn(u, "", 1);
        else this.googleTries.set(u, tries);
      });
      this.deps.log(`google: ${units.length} lines in ${this.deps.now() - begun} ms`);
      this.finish();
    }
    this.tick();
  }

  private async askGemini(units: string[], firstLine: number): Promise<void> {
    for (const u of units) this.blockAsked.add(u);
    const begun = this.deps.now();
    try {
      const before = this.lines
        .slice(Math.max(0, firstLine - 3), firstLine)
        .flatMap((l) => l.units.map((u) => this.known.get(u)?.ar ?? ""))
        .filter(Boolean);
      const res = await this.deps.gemini!.translate({ title: this.title, lines: units, names: this.names, before });
      this.usage = addUsage(this.usage, res.usage);
      let got = 0;
      units.forEach((u, i) => {
        // An answer left in the original language is no answer.
        if (res.lines[i] && hasArabicLetters(res.lines[i]!)) {
          got++;
          this.learn(u, res.lines[i]!, 2);
        } else this.geminiTries.set(u, (this.geminiTries.get(u) ?? 0) + 1);
      });
      for (const [a, b] of res.names) {
        this.names.delete(a);
        this.names.set(a, b);
      }
      while (this.names.size > MAX_NAMES) this.names.delete(this.names.keys().next().value!);
      this.geminiFails = got === 0 ? this.geminiFails + 1 : 0;
      if (got > 0) this.geminiProblem = null;
      else this.geminiRest = this.deps.now() + 10_000 * this.geminiFails;
      this.deps.log(
        `${res.model}: ${got}/${units.length} lines in ${this.deps.now() - begun} ms, ${res.usage.total} tokens (episode ${this.usage.total})`,
      );
    } catch (e) {
      const err = e instanceof GeminiError ? e : new GeminiError("busy", String(e).slice(0, 120), 15_000);
      this.geminiFails++;
      if (err.problem === "blocked") {
        // One line can block the whole request: try again in small parts, then leave it to Google.
        for (const u of units) this.geminiTries.set(u, (this.geminiTries.get(u) ?? 0) + 1);
        this.blockLines = SMALL_BLOCK;
      } else if (err.problem === "bad-key") {
        this.keyRefused = true;
        this.geminiProblem = "bad-key";
      } else {
        const rest = err.problem === "quota" ? err.retryMs : Math.min(err.retryMs * 2 ** (this.geminiFails - 1), 5 * 60_000);
        this.geminiRest = this.deps.now() + rest;
        this.geminiProblem = err.problem === "quota" ? "quota" : "gemini-busy";
      }
      this.deps.log(`gemini ${err.problem}: ${err.message}`);
    } finally {
      for (const u of units) this.blockAsked.delete(u);
    }
    if (!this.stopped) this.finish();
  }

  private learn(unit: string, ar: string, level: Level): void {
    if ((this.known.get(unit)?.level ?? 0) > level) return;
    this.known.set(unit, { ar, level });
  }

  private finish(): void {
    this.show();
    const lines: Saved["lines"] = {};
    for (const [text, e] of this.known) if (e.ar && e.ar !== text) lines[text] = [e.ar, e.level];
    this.deps.save({ v: 1, lines, names: [...this.names], usage: this.usage });
  }

  private show(): void {
    const cues: ArabicCue[] = [];
    for (const l of this.lines) {
      const ar = l.units.map((u) => this.known.get(u)?.ar);
      if (ar.some((a) => a == null)) continue;
      const text = joinSpeakers(ar.filter(Boolean) as string[]);
      if (text) cues.push({ start: l.start, end: l.end, text });
    }
    if (cues.length === 0) return;
    if (!this.firstShown) {
      this.firstShown = true;
      this.deps.log(`first Arabic after ${this.deps.now() - this.born} ms`);
    }
    this.deps.publish(cues);
  }

  private report(): void {
    const pos = this.deps.position();
    const plan = this.plan();
    const next = plan.filter((l) => l.end > pos && l.start < pos + 6 * 60);
    const done = next.filter((l) => l.level > 0).length;
    const ahead = readyAhead(plan, pos, readUntil(this.spans, pos));
    const stuck = this.deps.google.restingMs() > 0 && !this.geminiUsable();
    const missingSoon = next.some((l) => l.level === 0 && l.start < pos + 60);
    this.deps.status({
      phase: this.lines.length === 0 && ahead < 60 ? "reading" : !missingSoon ? "ready" : stuck ? "waiting" : "translating",
      engine: this.deps.gemini && !this.keyRefused && this.geminiProblem == null ? "gemini" : "google",
      problem: stuck && missingSoon ? "google-busy" : this.geminiProblem,
      usage: this.usage,
      progress: next.length > 0 ? done / next.length : 1,
      fine: this.isFine(plan, pos),
    });
  }

  private isFine(plan: PlanLine[], pos: number): boolean {
    const first = plan.find((l) => l.end > pos);
    if (!first) return false;
    // Before the first words of a film, those are what counts.
    const until = Math.max(pos, first.start) + FINE_SEC;
    return readUntil(this.spans, pos) >= Math.min(until, plan[plan.length - 1].end) && plan.every((l) => l.end <= pos || l.start >= until || l.level === 2);
  }

  /**
   * Translates to the end, quickly, for uses that need the whole file at once
   * (saving it, casting it). Gives up after `limitMs`.
   */
  async finishAll(limitMs: number): Promise<void> {
    const until = this.deps.now() + limitMs;
    while (!this.stopped && this.deps.now() < until) {
      const readTo = this.spans[0]?.[0] === 0 ? this.spans[0][1] : 0;
      if (readTo < Infinity) this.feed?.follow(readTo, this.spans);
      const units = new Set<string>();
      for (const l of this.lines) for (const u of l.units) if (!this.known.has(u)) units.add(u);
      if (units.size === 0 && readTo === Infinity) return;
      const ready = [...units].filter((u) => !this.quickAsked.has(u));
      if (ready.length > 0 && this.deps.google.restingMs() === 0) await this.askGoogle(ready, this.quickAsked, () => !this.stopped);
      else await new Promise((r) => setTimeout(r, 250));
    }
  }

  stop(): void {
    this.stopped = true;
    this.feed?.stop();
  }
}
