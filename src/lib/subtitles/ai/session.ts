/**
 * One film or episode: chooses the subtitle to translate, keeps every other
 * subtitle off the screen meanwhile, and steps back when there is nothing to
 * translate or when the viewer chose something else.
 *
 * With Gemini the translation always starts, also when the title comes with an
 * Arabic subtitle: that one is on screen until Gemini's lines are here, and
 * again when Gemini cannot go on. Google does not replace a ready one.
 */
import type { TrackInfo } from "@/lib/player/bridge";
import { normalizeLang } from "../language";
import { ArabicEngine, type ArabicCue, type EngineDeps, type Feed, type Saved } from "./engine";
import type { EmbeddedEvents } from "./embedded";
import type { RawCue } from "./lines";
import type { LiveMode } from "./live";
import type { Signal, SubsState } from "./state";
import { throttle } from "./store";
import { embeddedIndex, findArabic, isArabicTrack, isOurTrack, pickSource } from "./tracks";

export type View = {
  /** The file is open: an empty track list means there are none. */
  open: boolean;
  tracks: TrackInfo[];
  audioLang: string | undefined;
  playing: boolean;
  /** mpv draws the subtitle itself and has to load the file again to see new lines. */
  native: boolean;
};

export type SessionStart = {
  url: string;
  title: string;
  /** The automatic translation setting. */
  auto: boolean;
  /** What the viewer pressed for this title before: none, or a subtitle of their own. */
  choice: "off" | "other" | null;
  /** "Translate to Arabic" was pressed before the player opened another file. */
  forced?: boolean;
  /** The viewer chose the title's own Arabic subtitle over ours before. */
  readyFirst?: boolean;
  /** Addons have already answered. */
  searched: boolean;
};

export type SessionDeps = Pick<EngineDeps, "now" | "position" | "google" | "gemini" | "log"> & {
  select(id: string | null): void;
  addTrack(path: string, title: string): Promise<boolean>;
  removeTrack(id: string): void;
  /** The viewer is adding or editing a subtitle: nothing else is selected meanwhile. */
  held(): boolean;
  /** A track the viewer's block list leaves out. */
  blocked(t: TrackInfo): boolean;
  /** The best of the player's own tracks, for when Arabic is not possible. */
  original(tracks: TrackInfo[]): string | null;
  load(): Promise<Saved | null>;
  save(data: Saved): void;
  writeFile(cues: ArabicCue[], variant: number): Promise<string | null>;
  readExternal(url: string): Promise<RawCue[]>;
  openEmbedded(index: number, events: EmbeddedEvents): Feed;
  /** Corrects a downloaded subtitle against the audio, when that is turned on. */
  align?(cues: RawCue[]): Promise<((sec: number) => number) | null>;
  setMode(mode: LiveMode): void;
  setCues(cues: ArabicCue[]): void;
  setState(s: Partial<SubsState> | null): void;
};

/** Addons usually answer well before this. */
const SEARCH_LIMIT_MS = 20_000;
const GEMINI_WAIT_MS = 10_000;
/** A built-in subtitle that gives nothing for this long is replaced. */
const SLOW_SOURCE_MS = 12_000;
/** Nothing in Arabic for this long, with no translator answering: show the original. */
const GIVE_UP_MS = 40_000;
/** Sources that failed are tried again: a torrent may just be starting. */
const RETRY_FAILED_MS = 20_000;
const MAX_RETRIES = 8;
/** Our track is not in the player's list: load it again after this. */
const ADD_AGAIN_MS = 5_000;
/** A loaded track shows up in the player's list within this time. */
const LISTED_MS = 1_500;
const FILE_MS = 2_000;
const NATIVE_FILE_MS = 6_000;
const SAVE_MS = 2_000;

/** For the log: never what an addon wrote as the title. */
function describe(t: TrackInfo): string {
  const lang = normalizeLang(t.lang);
  return `${t.external ? "downloaded" : "built-in"} ${/^[a-z]{2,3}(-[a-z0-9]{2,4})?$/.test(lang) ? lang : "unnamed"} subtitle`;
}

export class ArabicSession {
  private view: View = { open: false, tracks: [], audioLang: undefined, playing: false, native: false };
  private engine: ArabicEngine | null = null;
  private saved: Saved | null = null;
  private loaded = false;
  private source: TrackInfo | null = null;
  /** Its number among the subtitles inside the file. */
  private sourceIndex = -1;
  private sourceSince = 0;
  private sourceRead = false;
  private failed = new Set<string>();
  private failedAt = 0;
  private retries = 0;
  private listEmpty = true;
  private choice: SessionStart["choice"];
  private forced = false;
  private searching = true;
  private released = false;
  private gaveUp = false;
  /** Gemini's lines are here: ours takes the place of the title's own Arabic. */
  private better = false;
  /** No translator answers right now. */
  private stuck = false;
  /** The subtitle on screen when "Translate to Arabic" was pressed. */
  private preferred: string | null = null;
  /** The latest Arabic lines, once there are any. */
  private shown: ArabicCue[] | null = null;
  /** Our track is in the player's list. */
  private listed = false;
  private adding = false;
  private addedAt = -Infinity;
  /** The file our track was last loaded from. */
  private path: string | null = null;
  private variant = 0;
  private originalId: string | null = null;
  /** The last decision that went to the log. */
  private decided = "";
  private closed = false;
  private readonly born: number;
  private readonly keep: ReturnType<typeof throttle<Saved>>;
  private readonly file: ReturnType<typeof throttle<ArabicCue[]>>;
  private readonly nativeFile: ReturnType<typeof throttle<ArabicCue[]>>;
  /** The end of the last change to the subtitle file. */
  private writing: Promise<unknown> = Promise.resolve();

  constructor(
    private deps: SessionDeps,
    private start: SessionStart,
  ) {
    this.born = deps.now();
    this.choice = start.choice;
    this.forced = start.forced === true;
    this.searching = !start.searched;
    this.keep = throttle(SAVE_MS, (d) => deps.save(d));
    this.file = throttle(FILE_MS, (c) => this.inTurn(() => deps.writeFile(c, this.variant)));
    this.nativeFile = throttle(NATIVE_FILE_MS, () => this.inTurn(() => this.replaceTrack()));
    // Before the first frame: a built-in English subtitle may be on by default.
    if (this.wanted()) deps.setMode("pending");
    void deps.load().then((s) => {
      if (this.closed) return;
      this.saved = s;
      this.loaded = true;
      this.update();
    });
  }

  /** What the viewer decided, for a session that goes on from this one. */
  get decision(): Pick<SessionStart, "choice" | "forced"> {
    return { choice: this.choice, forced: this.forced };
  }

  /** Our translation leaves a ready Arabic subtitle where it is. */
  private get readyFirst(): boolean {
    return !this.deps.gemini || this.start.readyFirst === true;
  }

  /** The title's own Arabic, while it is the better one to look at. */
  private standIn(): TrackInfo | null {
    if (this.forced || this.better) return null;
    return findArabic(this.view.tracks.filter((t) => !isOurTrack(t) && !this.deps.blocked(t)));
  }

  private wanted(): boolean {
    return (this.start.auto || this.forced) && this.choice === null;
  }

  signal(s: Signal): void {
    if (s.type === "searched") {
      if (s.url === this.start.url) this.searching = false;
    } else if (s.type === "translate") {
      const current = this.view.tracks.find((t) => t.selected);
      this.want(true);
      this.addedAt = -Infinity;
      this.failed.clear();
      if (current && !isOurTrack(current) && !isArabicTrack(current) && current.id !== this.source?.id) this.preferred = current.id;
    } else if (s.type === "automatic") {
      this.want(false);
      this.addedAt = -Infinity;
      this.failed.clear();
    } else if (s.type === "picked") {
      if (s.ours) this.want(true); // also when a ready Arabic subtitle is there
      else this.choice = s.off ? "off" : "other";
    } else if (!s.on) {
      this.addedAt = -Infinity;
      if (this.view.native && this.shown) this.nativeFile.call(this.shown); // new lines waited for this
    }
    this.update();
  }

  /** Arabic again; `forced`: our translation, whatever else there is. */
  private want(forced: boolean): void {
    this.choice = null;
    this.forced = forced;
    this.gaveUp = this.released = false;
  }

  /** Called on every change in the player and twice a second. */
  update(next: Partial<View> = {}): void {
    if (this.closed) return;
    this.view = { ...this.view, ...next };
    const { tracks } = this.view;
    const selected = tracks.find((t) => t.selected) ?? null;
    this.noticeReload(tracks);
    if (selected && isOurTrack(selected)) this.adding = false;
    if (this.searching && this.deps.now() - this.born > SEARCH_LIMIT_MS) this.searching = false;

    // Without the automatic translation there is nothing to go back to.
    this.deps.setState({ choice: this.start.auto ? this.choice : null });
    if (!this.wanted()) {
      this.stepAside(this.choice === "off" ? "the viewer turned subtitles off" : this.choice ? "the viewer chose another subtitle" : "turned off in the settings");
      return;
    }
    if (this.deps.held()) {
      if (selected) this.deps.setMode(isOurTrack(selected) ? "on" : "off");
      this.engine?.tick();
      return;
    }
    const usable = tracks.filter((t) => isOurTrack(t) || !this.deps.blocked(t));
    if (!this.forced) {
      const arabic = this.readyFirst ? findArabic(usable) : null;
      if (arabic || normalizeLang(this.view.audioLang) === "ar") {
        this.stepAside(arabic ? `Arabic is there: ${describe(arabic)}` : "the audio is Arabic");
        if (arabic && !(selected && !isOurTrack(selected) && isArabicTrack(selected))) this.deps.select(arabic.id);
        return;
      }
    }
    this.translate(usable);
    // A finished translation has no new lines that would bring our track back.
    if (this.shown && !this.standIn() && this.view.open && !this.listed && !this.adding && this.deps.now() - this.addedAt > ADD_AGAIN_MS) this.addTrack();
    this.holdScreen(tracks, selected);
    this.engine?.setActive(true);
    this.engine?.tick();
  }

  private stepAside(why: string): void {
    this.decide(`skipped (${why})`);
    this.engine?.setActive(false);
    this.deps.setMode("off");
    this.deps.setState({ phase: "idle" });
  }

  /** Whether Arabic starts by itself, and why: one line each time that changes. */
  private decide(what: string): void {
    if (what === this.decided) return;
    this.decided = what;
    this.deps.log(`auto: ${what}`);
  }

  /**
   * The player empties its list whenever it opens a file, the same one again
   * too: the PC woke up, the connection was lost. Our track is gone then, but
   * nobody turned it off.
   */
  private noticeReload(tracks: TrackInfo[]): void {
    const empty = tracks.length === 0;
    const listed = tracks.some(isOurTrack);
    if ((empty && !this.listEmpty) || (this.listed && !listed)) {
      this.adding = false;
      this.addedAt = -Infinity;
      this.failed.clear();
      this.released = this.gaveUp = false;
      this.originalId = null;
    }
    this.listEmpty = empty;
    this.listed = listed;
    // Tracks of the film before can still be listed at first.
    const s = this.source;
    if (!s || s.external || empty) return;
    if (embeddedIndex(tracks, s.id) === this.sourceIndex && tracks.find((t) => t.id === s.id)?.lang === s.lang) return;
    this.engine?.stop();
    this.engine = this.source = this.shown = null;
    this.better = false;
    this.deps.setCues([]);
  }

  /** While Arabic is wanted, no other subtitle stays selected. */
  private holdScreen(tracks: TrackInfo[], selected: TrackInfo | null): void {
    const ready = this.standIn();
    if (ready) {
      this.deps.setMode("off");
      if (selected?.id !== ready.id) this.deps.select(ready.id);
      return;
    }
    // Ours is on its way to the list: the Arabic that is there stays until then.
    if (this.better && !this.listed && selected && !isOurTrack(selected) && isArabicTrack(selected)) return;
    if (this.released || this.gaveUp) {
      this.deps.setMode("off");
      return;
    }
    if (selected && isOurTrack(selected)) {
      this.deps.setMode("on");
      return;
    }
    this.deps.setMode("pending");
    const ours = tracks.find(isOurTrack);
    if (ours && this.shown) this.deps.select(ours.id);
    else if (selected) {
      this.originalId ??= selected.id;
      this.deps.select(null);
    }
  }

  private release(): void {
    const { tracks } = this.view;
    const id = tracks.some((t) => t.id === this.originalId) ? this.originalId : this.deps.original(tracks);
    if (id) this.deps.select(id);
  }

  private translate(tracks: TrackInfo[]): void {
    if (!this.loaded || !this.view.open) {
      this.deps.setState({ phase: "looking" });
      return;
    }
    const now = this.deps.now();
    if (this.source && !this.sourceRead && now - this.sourceSince > SLOW_SOURCE_MS && !this.source.external) {
      const other = pickSource(tracks, this.view.audioLang, false, new Set([...this.failed, this.source.id]));
      if (other.kind === "use") this.dropSource("too slow");
    }
    if (this.preferred) {
      const t = tracks.find((x) => x.id === this.preferred);
      this.preferred = null;
      if (t) this.open(t);
    }
    if (!this.source) {
      const pick = pickSource(tracks, this.view.audioLang, this.searching, this.failed);
      if (pick.kind === "use") {
        this.open(pick.track);
      } else if (pick.kind === "wait") {
        this.deps.setState({ phase: "looking" });
      } else {
        // With Arabic on screen there is nothing to tell the viewer.
        this.deps.setState({ phase: this.standIn() ? "idle" : pick.why });
        this.decide(`skipped (${pick.why === "images" ? "the subtitles are pictures" : "no subtitle to translate"})`);
        if (!this.released) {
          this.released = true;
          this.deps.setMode("off");
          if (!this.standIn()) this.release();
        }
        if (this.failed.size > 0 && this.retries < MAX_RETRIES && now - this.failedAt > RETRY_FAILED_MS) {
          this.retries++;
          this.failed.clear();
        }
      }
    }
    if (this.engine) this.engine.geminiAllowed = this.forced || !this.readyFirst || !this.searching || now - this.born > GEMINI_WAIT_MS;
    const stuck = this.source && !this.shown && this.stuck && now - this.sourceSince > GIVE_UP_MS;
    if (stuck && !this.gaveUp) {
      this.gaveUp = true;
      const ready = this.standIn();
      this.decide(`skipped (no translator answers, so the ${ready ? "ready Arabic one" : "original"} is shown)`);
      this.deps.setMode("off");
      if (!ready) this.release();
    }
    if (this.source && !this.gaveUp) this.decide(`started (${this.forced ? "asked for by the viewer, " : ""}from the ${describe(this.source)})`);
  }

  private makeEngine(): ArabicEngine {
    return new ArabicEngine(
      {
        now: this.deps.now,
        position: this.deps.position,
        playing: () => this.view.playing,
        google: this.deps.google,
        gemini: this.deps.gemini,
        log: this.deps.log,
        save: (d) => {
          this.saved = d; // the next engine goes on from here
          this.keep.call(d);
        },
        publish: (cues) => this.publish(cues),
        status: (s) => {
          const { fine, ...told } = s;
          this.stuck = s.phase === "waiting";
          // Given back only when Gemini cannot go on, not after every jump.
          if (fine) {
            if (!this.better && this.listed && this.shown && this.view.native) this.nativeFile.call(this.shown);
            this.better = true;
          }
          else if (s.problem) this.better = false;
          this.deps.setState(told);
        },
      },
      this.start.title,
      this.saved,
      this.forced || !this.readyFirst,
    );
  }

  private open(track: TrackInfo): void {
    this.engine?.feed?.stop();
    if (!this.engine || this.sourceRead) {
      this.engine?.stop();
      this.engine = this.makeEngine();
    }
    const engine = this.engine;
    this.source = track;
    this.sourceIndex = embeddedIndex(this.view.tracks, track.id);
    this.sourceSince = this.deps.now();
    this.sourceRead = false;
    const lang = normalizeLang(track.lang);
    engine.setLanguage(/^[a-z]{2}$/.test(lang) ? lang : "auto");
    this.deps.setState({ phase: "reading" });
    const mine = () => this.source === track && this.engine === engine && !this.closed;
    if (!track.external) {
      engine.feed = this.deps.openEmbedded(this.sourceIndex, {
        add: (cues, from, to) => {
          if (!mine()) return;
          this.sourceWorks();
          engine.add(cues, from, to);
        },
        failed: (reason) => {
          if (mine()) this.dropSource(reason);
        },
      });
      return;
    }
    const url = track.url ?? track.externalFilename ?? "";
    this.deps
      .readExternal(url)
      .then((cues) => {
        if (!mine()) return;
        if (cues.length === 0) return this.dropSource("empty");
        this.sourceWorks();
        engine.add(cues, 0, Infinity);
        void this.deps.align?.(cues).then((shift) => {
          if (shift && mine()) engine.retime(shift);
        });
      })
      .catch(() => {
        if (mine()) this.dropSource("not readable");
      });
  }

  /** Lines are coming: the original steps aside, also when it had been shown. */
  private sourceWorks(): void {
    this.sourceRead = true;
    this.released = false;
  }

  private dropSource(reason: string): void {
    if (!this.source) return;
    this.deps.log(`subtitle not usable: ${reason}`);
    this.failed.add(this.source.id);
    this.failedAt = this.deps.now();
    if (this.engine) {
      this.engine.feed?.stop();
      this.engine.feed = null;
    }
    this.source = null;
  }

  private publish(cues: ArabicCue[]): void {
    this.deps.setCues(cues);
    const first = !this.shown;
    this.shown = cues;
    if (first) this.gaveUp = false;
    // Loaded when it is its turn. Where the player draws the file, new lines are a new
    // track that comes up selected: not while the ready Arabic one is on screen.
    if (this.standIn() && (!this.listed || this.view.native)) return;
    if (first && !this.listed) this.addTrack();
    else if (this.view.native) this.nativeFile.call(cues);
    else this.file.call(cues);
  }

  private trackTitle(): string {
    return `العربية (${this.deps.gemini ? "Gemini" : "Google"})`;
  }

  /** Changes to the subtitle file, one after the other. */
  private inTurn(change: () => Promise<unknown>): void {
    this.writing = this.writing.then(change);
  }

  private addTrack(): void {
    this.adding = true;
    this.addedAt = this.deps.now();
    this.inTurn(() => this.addFile());
  }

  /** False when our track was not loaded. */
  private async addFile(): Promise<boolean> {
    const cues = this.shown;
    // The viewer may choose something else while the file is being written.
    const stop = () => this.closed || this.choice !== null || this.deps.held();
    const path = cues && !stop() ? await this.deps.writeFile(cues, this.variant) : null;
    const ok = path != null && !stop() && (await this.deps.addTrack(path, this.trackTitle()));
    if (ok) this.path = path;
    else this.adding = false;
    return ok;
  }

  /** Players that draw the file themselves only see new lines in a new file. */
  private async replaceTrack(): Promise<void> {
    if (this.standIn() || this.closed || this.choice !== null || this.deps.held()) return;
    const old = this.view.tracks.filter(isOurTrack);
    this.variant = 1 - this.variant;
    this.adding = true;
    if (!(await this.addFile())) this.variant = 1 - this.variant;
    else if (!this.closed) for (const t of old) this.deps.removeTrack(t.id);
  }

  /** The whole file in Arabic, when ours is the one on screen. */
  async finish(limitMs: number): Promise<void> {
    if (this.closed || !this.engine || !this.view.tracks.some((t) => t.selected && isOurTrack(t))) return;
    await this.engine.finishAll(limitMs);
    this.file.flush();
    this.nativeFile.flush();
    let written = false;
    void this.writing.then(() => (written = true));
    // Whoever asked reads the name of the file from the player's list.
    const until = this.deps.now() + LISTED_MS;
    const onScreen = () => this.view.tracks.some((t) => t.selected && (t.url ?? t.externalFilename) === this.path);
    while (!this.closed && this.deps.now() < until && !(written && (onScreen() || this.choice !== null))) {
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  close(): void {
    if (this.closed) return;
    if (!this.decided) this.decide("skipped (closed before a subtitle to translate was found)");
    this.keep.flush();
    this.file.flush();
    this.closed = true;
    this.engine?.stop();
    this.deps.setMode("off");
    this.deps.setCues([]);
    this.deps.setState(null);
  }
}
