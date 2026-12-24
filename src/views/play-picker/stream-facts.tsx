import { Film, HardDrive, Languages, ListVideo, Users, Volume2, Zap, type LucideIcon } from "lucide-react";
import { qualityConfidence } from "@/components/format-badge";
import { SourceLines } from "@/components/source-lines";
import { t } from "@/lib/i18n";
import { extraLines, releaseName } from "@/lib/streams/row-text";
import type { ScoredStream } from "@/lib/streams/types";
import { isRoughSource } from "./picker-utils";
import { audioText, languagesText, pictureText, sizeText, sourceText } from "./stream-words";

/** "1080p · BluRay", the same for every addon. */
export function StreamQuality({ stream, className = "" }: { stream: ScoredStream; className?: string }) {
  const confidence = qualityConfidence(stream);
  const words = [
    confidence === "unlabeled" ? t("No Label") : stream.resolution,
    sourceText(stream),
    confidence === "unverified" && !isRoughSource(stream) && t("Unverified"),
  ].filter(Boolean);
  return (
    <span className={`font-semibold text-ink ${className}`}>
      {words.map((w, i) => (
        <span key={i}>
          {i > 0 && <span className="text-ink-subtle"> · </span>}
          <bdi>{w}</bdi>
        </span>
      ))}
    </span>
  );
}

/** Episodes of a pack, size, sound, languages, picture and peers, always in this order, with the same signs. */
export function StreamFacts({ stream, className = "" }: { stream: ScoredStream; className?: string }) {
  const facts: Array<[LucideIcon, string, string | null]> = [
    [ListVideo, "Episodes", stream.episodesInPack ? t("{n} episodes", { n: stream.episodesInPack }) : null],
    [HardDrive, "Size", sizeText(stream)],
    [Volume2, "Audio", audioText(stream)],
    [Languages, "Languages", languagesText(stream)],
    [Film, "Codec", pictureText(stream)],
    [Users, "Peers", stream.seeders != null ? t("{n} seeders", { n: stream.seeders }) : null],
  ];
  const known = facts.filter(([, , text]) => text);
  if (known.length === 0) return null;
  return (
    <ul className={`flex flex-wrap items-center gap-x-5 gap-y-1.5 text-label text-ink-muted ${className}`}>
      {known.map(([Icon, name, text]) => (
        <li key={name} title={t(name)} className="inline-flex items-center gap-1.5">
          <Icon size={15} strokeWidth={2} aria-hidden className="shrink-0 text-ink-subtle" />
          <span className="sr-only">{t(name)}: </span>
          <bdi>{text}</bdi>
        </li>
      ))}
    </ul>
  );
}

/** What tells two sources with the same facts apart: the name of the file, and
 *  in full also what only the addon knows. */
export function StreamFile({ stream, full = false, wrap = full }: { stream: ScoredStream; full?: boolean; wrap?: boolean }) {
  const file = releaseName(stream);
  return (
    <>
      {full &&
        extraLines(stream).map((line) => (
          <p key={line} className="source-text break-words">
            <SourceLines text={line} />
          </p>
        ))}
      {file && (
        <p data-file data-no-translate title={file} className={`source-text ${wrap ? "break-words" : "truncate"}`}>
          {file}
        </p>
      )}
    </>
  );
}

/** It starts at once. */
export function ReadyChip({ children }: { children?: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent/15 px-2.5 py-1 text-caption font-semibold leading-none text-accent">
      <Zap size={12} fill="currentColor" strokeWidth={0} aria-hidden />
      {children ?? t("Cached")}
    </span>
  );
}
