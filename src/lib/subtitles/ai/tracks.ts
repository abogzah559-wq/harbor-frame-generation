/** Which subtitle to show or translate, from the tracks the player knows. */
import type { TrackInfo } from "@/lib/player/bridge";
import { isImageSubTrack } from "@/lib/player/sub-format";
import { normalizeLang } from "../language";

const nameOf = (t: TrackInfo) => `${t.title ?? ""} ${t.label ?? ""}`;

/** Our own translation, a file in the "ai-subs" cache folder. */
export function isOurTrack(t: Pick<TrackInfo, "url" | "externalFilename"> | null | undefined): boolean {
  return !!t && /[\\/]ai-subs[\\/]/.test(t.url ?? t.externalFilename ?? "");
}

/**
 * What was picked in the menu; null means none. The list can be empty for a
 * moment, so a track that is not in it is still a track.
 */
export function pickedTrack(tracks: TrackInfo[], id: string | null): TrackInfo | { id: string } | null {
  return id === null ? null : (tracks.find((t) => t.id === id) ?? { id });
}

export function isArabicTrack(t: TrackInfo): boolean {
  if (/arabic|عربي|العربية/i.test(nameOf(t))) return true;
  return normalizeLang(t.lang) === "ar";
}

/** Forced, signs or commentary tracks: they do not carry the dialogue. */
function isPartial(t: TrackInfo): boolean {
  return !!t.forced || /\bforced\b|\bsigns?\b|\bsongs?\b|commentary|karaoke/i.test(nameOf(t));
}

const isText = (t: TrackInfo) => !isImageSubTrack(t) && !/eia|cea|608|708|teletext/i.test(t.codec ?? "");
const isSdh = (t: TrackInfo) => !!t.hearingImpaired || /\bsdh\b|\bcc\b|hearing/i.test(nameOf(t));

export function findArabic(tracks: TrackInfo[]): TrackInfo | null {
  const all = tracks.filter((t) => t.kind === "subtitle" && !isOurTrack(t) && isArabicTrack(t) && !isPartial(t));
  return all.find((t) => t.selected) ?? all.find((t) => !t.external && isText(t)) ?? all.find(isText) ?? all[0] ?? null;
}

export type SourceChoice =
  | { kind: "use"; track: TrackInfo }
  /** Something better may still arrive. */
  | { kind: "wait" }
  | { kind: "none"; why: "images" | "nothing" };

/**
 * The subtitle to translate: built-in English, then built-in in the language
 * being spoken, then English from addons, then whatever text there is.
 * `searching`: addons may still add tracks.
 */
export function pickSource(tracks: TrackInfo[], audioLang: string | undefined, searching: boolean, failed: ReadonlySet<string>): SourceChoice {
  const usable = tracks
    .filter((t) => t.kind === "subtitle" && !isOurTrack(t) && !failed.has(t.id) && isText(t) && !isPartial(t) && !isArabicTrack(t))
    .sort((a, b) => +isSdh(a) - +isSdh(b));
  const english = (t: TrackInfo) => normalizeLang(t.lang) === "en" || (!t.lang && /english/i.test(nameOf(t)));
  const spoken = normalizeLang(audioLang);
  const sure =
    usable.find((t) => !t.external && english(t)) ??
    usable.find((t) => !t.external && !!spoken && normalizeLang(t.lang) === spoken) ??
    usable.find(english);
  if (sure) return { kind: "use", track: sure };
  if (searching) return { kind: "wait" };
  const any = usable.find((t) => !t.external) ?? usable[0];
  if (any) return { kind: "use", track: any };
  return { kind: "none", why: tracks.some((t) => isImageSubTrack(t) && !failed.has(t.id)) ? "images" : "nothing" };
}

/** Its number among the subtitles inside the file, as ffmpeg counts them. */
export function embeddedIndex(tracks: TrackInfo[], id: string): number {
  return tracks.filter((t) => t.kind === "subtitle" && !t.external && !t.url).findIndex((t) => t.id === id);
}
