import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useArabicText } from "@/lib/arabic-text";
import { FitText } from "@/components/fit-text";
import { AwardLogo, laurelColorFor } from "@/components/icons/award-logo";
import { Laurel } from "@/components/icons/laurel";
import { PictureImg } from "@/components/picture";
import { useSettings } from "@/lib/settings";
import { IMG } from "@/lib/providers/tmdb/tmdb-client";
import {
  tmdbPerson,
  tmdbPersonCached,
  type PersonCredit,
  type PersonDetail,
} from "@/lib/providers/tmdb/tmdb-people";
import { awardSummary, useAwards } from "@/lib/providers/wikidata";
import { t } from "@/lib/i18n";

const CARD_W = 320;
const CARD_H = 260;

export function PersonHoverCard({
  personId,
  anchor,
  onEnter,
  onLeave,
}: {
  personId: number;
  anchor: DOMRect;
  onEnter: () => void;
  onLeave: () => void;
}) {
  const { settings } = useSettings();
  const [person, setPerson] = useState<PersonDetail | null>(
    () => tmdbPersonCached(personId) ?? null,
  );

  useEffect(() => {
    if (tmdbPersonCached(personId)) {
      setPerson(tmdbPersonCached(personId)!);
      return;
    }
    let cancelled = false;
    tmdbPerson(settings.tmdbKey, personId)
      .then((p) => !cancelled && setPerson(p))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [personId, settings.tmdbKey]);

  const liveAwards = useAwards(person?.imdbId ?? undefined);
  const chips = useMemo(() => awardSummary(liveAwards ?? []).slice(0, 4), [liveAwards]);
  const knownFor = useMemo(() => topKnownFor(person), [person]);
  // Three lines are shown: the first paragraph is more than enough.
  const bio = useArabicText(person?.biography.trim().split("\n")[0] ?? "");

  const gap = 10;
  const below = anchor.bottom + gap + CARD_H < window.innerHeight;
  const top = below ? anchor.bottom + gap : anchor.top - gap - CARD_H;
  const left = Math.max(12, Math.min(anchor.left - 8, window.innerWidth - CARD_W - 12));

  const photo = person?.profilePath ? `${IMG}/w185${person.profilePath}` : null;

  return createPortal(
    <div
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      style={{ left, top, width: CARD_W }}
      className="fixed z-[150] overflow-hidden rounded-xl border border-edge bg-elevated/95 shadow-[0_24px_64px_-18px_rgba(0,0,0,0.8)] animate-popover-in"
    >
      <div className="flex gap-3.5 p-4">
        {photo ? (
          <PictureImg
            src={photo}
            className="h-[68px] w-[68px] shrink-0 rounded-xl object-cover object-top ring-1 ring-edge-soft"
          />
        ) : (
          <div className="flex h-[68px] w-[68px] shrink-0 items-center justify-center rounded-xl bg-raised text-heading font-semibold text-ink-subtle ring-1 ring-edge-soft">
            {initials(person?.name ?? "")}
          </div>
        )}
        <div className="flex min-w-0 flex-col justify-center gap-0.5">
          {person ? (
            <FitText lines={2} data-no-translate className="text-field font-semibold leading-tight text-ink">
              {person.name}
            </FitText>
          ) : (
            <span className="harbor-loading h-4 w-32 rounded" />
          )}
          {person?.knownForDepartment && (
            <span className="text-caption font-medium text-accent">
              {roleLabel(person.knownForDepartment)}
            </span>
          )}
          {person && (
            <span className="text-body text-ink-subtle">{lifeLine(person)}</span>
          )}
        </div>
      </div>

      {bio && <p dir="auto" className="mx-4 mb-1 text-body leading-relaxed text-ink-muted line-clamp-3 [text-align:match-parent]">{bio}</p>}

      {knownFor.length > 0 && (
        <div className="flex items-baseline gap-1.5 px-4 pt-2 pb-1 text-caption">
          <span className="shrink-0 font-medium text-ink-subtle">
            {t("Known for")}
          </span>
          <FitText dir="rtl" lines={2} data-no-translate className="text-ink-muted">{knownFor.join(" · ")}</FitText>
        </div>
      )}

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-edge-soft/60 px-4 py-2.5">
          {chips.map((c) => {
            const tint = laurelColorFor(c.type);
            return (
              <span
                key={c.type}
                className="flex items-center gap-1 text-caption font-semibold text-ink-muted"
                style={tint ? { color: tint } : undefined}
              >
                <Laurel size={26}>
                  <AwardLogo type={c.type} size={12} />
                </Laurel>
                {c.wins > 0 ? `${c.wins}` : `${c.nominations}`}
              </span>
            );
          })}
        </div>
      )}
    </div>,
    document.body,
  );
}

function topKnownFor(person: PersonDetail | null): string[] {
  if (!person) return [];
  const all: PersonCredit[] = [...person.cast, ...person.crew];
  const seen = new Set<string>();
  return all
    .filter((c) => c.title && !seen.has(c.title) && (seen.add(c.title), true))
    .sort((a, b) => b.voteCount - a.voteCount)
    .slice(0, 3)
    .map((c) => c.title);
}

function roleLabel(dept: string): string {
  const d = dept.toLowerCase();
  if (d === "acting") return t("Actor");
  if (d === "directing") return t("Director");
  if (d === "writing") return t("Writer");
  if (d === "production") return t("Producer");
  if (d === "sound") return t("Composer");
  if (d === "camera") return t("Cinematographer");
  return dept;
}

function lifeLine(person: PersonDetail): string {
  const birthYear = person.birthday ? Number(person.birthday.slice(0, 4)) : null;
  const place = person.placeOfBirth?.split(",").pop()?.trim();
  if (birthYear && person.deathday) {
    return `${birthYear} – ${Number(person.deathday.slice(0, 4))}`;
  }
  const parts: string[] = [];
  if (birthYear) parts.push(t("Born {year}", { year: birthYear }));
  if (place) parts.push(place);
  return parts.join(" · ");
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
