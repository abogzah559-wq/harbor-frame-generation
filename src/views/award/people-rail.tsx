import { useArabicText } from "@/lib/arabic-text";
import { FitText } from "@/components/fit-text";
import { Poster } from "@/components/poster";
import { Row } from "@/components/row";
import type { AwardPerson } from "@/lib/awards/award-page";
import { useT } from "@/lib/i18n";
import { useView } from "@/lib/view";

export function PeopleRail({
  title,
  people,
  loading,
  tint,
}: {
  title: string;
  people: AwardPerson[];
  loading: boolean;
  tint: string;
}) {
  if (!loading && people.length === 0) return null;
  const skeleton = loading && people.length === 0;
  return (
    <Row title={title} min={148} shape="person">
      {skeleton
        ? Array.from({ length: 8 }).map((_, i) => <PersonSkeleton key={i} />)
        : people.map((p) => <PersonCard key={p.id} person={p} tint={tint} />)}
    </Row>
  );
}

function PersonCard({ person, tint }: { person: AwardPerson; tint: string }) {
  const t = useT();
  const { openPerson } = useView();
  const work = useArabicText(person.work ?? "");
  return (
    <button
      onClick={() => openPerson(person.id)}
      className="group flex w-full min-w-0 flex-col gap-2.5 text-start"
    >
      <div className="harbor-lift relative">
        <Poster
          src={person.photo ?? undefined}
          seed={String(person.id)}
          ratio="portrait"
          className="focus-frame harbor-card-ring"
        />
        {person.wins > 1 && (
          <span
            className="absolute end-2 top-2 rounded-full px-1.5 py-0.5 text-micro font-bold text-canvas shadow-sm"
            style={{ backgroundColor: tint }}
            title={t("{n} wins", { n: person.wins })}
          >
            {person.wins}x
          </span>
        )}
      </div>
      <div className="flex flex-col gap-0.5 px-0.5">
        <FitText lines={2} data-no-translate className="text-label font-semibold text-ink">{person.name}</FitText>
        {work && (
          <FitText lines={2} data-no-translate className="text-body text-ink-muted">{work}</FitText>
        )}
      </div>
    </button>
  );
}

function PersonSkeleton() {
  return (
    <div className="flex w-full flex-col gap-2.5">
      <div className="harbor-loading aspect-[2/3] rounded-[var(--poster-radius,12px)]" />
      <div className="flex flex-col gap-1.5">
        <div className="harbor-loading h-3 w-3/4 rounded-full" />
        <div className="harbor-loading h-2.5 w-1/2 rounded-full" />
      </div>
    </div>
  );
}
