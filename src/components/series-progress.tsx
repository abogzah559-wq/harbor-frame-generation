import { Play } from "lucide-react";
import { FitText } from "@/components/fit-text";
import { Kashida } from "@/components/kashida";
import { useArabicMeta } from "@/lib/arabic-meta";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { isUnreleased } from "@/lib/unreleased";
import { useView } from "@/lib/view";
import { useWatchedFilms } from "@/lib/watched-films";

/** Where the viewer is in a series of films: a button for the first one they
 *  have not watched, and a line for each film, filled when it was. */
export function SeriesProgress({ films }: { films: Meta[] }) {
  const t = useT();
  const { settings } = useSettings();
  const { openPicker } = useView();
  const marks = useWatchedFilms(films);
  const watched = marks.filter(Boolean).length;
  // One that has no date yet is not out either.
  const next = films.find((f, i) => !marks[i] && (f.releaseDate || f.releaseInfo) && !isUnreleased(f));
  const first = next ?? films[0];
  const { name } = useArabicMeta(first);
  return (
    <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-4" data-series-progress={`${watched}/${films.length}`}>
      <button type="button" onClick={() => openPicker(first, undefined, { autoPlay: settings.instantPlay })} className="btn btn-lg btn-primary">
        <Play size={20} fill="currentColor" />
        <Kashida max={1}>{t(!next ? "Watch it again" : watched > 0 ? "Go on with the series" : "Start the series")}</Kashida>
      </button>
      <div className="flex min-w-0 flex-col gap-2">
        <FitText as="p" data-no-translate className="max-w-[420px] text-field font-semibold text-ink">
          {name}
        </FitText>
        <div className="flex items-center gap-3">
          <span aria-hidden className="flex gap-1.5">
            {films.slice(0, 24).map((f, i) => (
              <span key={f.id} className={`h-1 rounded-full ${films.length > 12 ? "w-3" : "w-6"} ${marks[i] ? "bg-accent" : f === next ? "bg-ink" : "bg-ink/25"}`} />
            ))}
          </span>
          {watched > 0 && <span className="text-label font-medium text-ink-muted">{t("{n} of {total} watched", { n: watched, total: films.length })}</span>}
        </div>
      </div>
    </div>
  );
}

/** Its room while the films are on their way. */
export function SeriesProgressRoom() {
  return (
    <div aria-hidden className="invisible mt-7">
      <span className="btn btn-lg btn-primary">&nbsp;</span>
    </div>
  );
}
