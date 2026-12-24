import { useCallback, useEffect, useMemo, useState } from "react";
import { NoAnswer } from "@/components/no-answer";
import { unanswered } from "@/lib/feed/unanswered";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { useAskAgain } from "@/lib/use-ask-again";
import type { MetaFilter } from "@/lib/view";
import { CinemetaFallback } from "./cinemeta-fallback";
import { RailSection } from "./rail-section";
import { railsForFilter, type AnyRail } from "./rails-config";
import { RowCountContext } from "./spotlight-gate";
import { SpotlightSection } from "./spotlight-section";
import { TopicSection } from "./topic-section";

export function Rails({ filter }: { filter: MetaFilter }) {
  const { settings } = useSettings();
  const rails = useMemo(() => railsForFilter(filter), [filter]);
  const { failed, setFailed, again, retry } = useAskAgain();
  if (!settings.tmdbKey) return <CinemetaFallback filter={filter} />;
  return (
    <>
      {failed && <NoAnswer onRetry={retry} />}
      <Sections key={again} filter={filter} rails={rails} failed={failed} onFailed={setFailed} />
    </>
  );
}

function Sections({
  filter,
  rails,
  failed,
  onFailed,
}: {
  filter: MetaFilter;
  rails: AnyRail[];
  failed: boolean;
  onFailed: (failed: boolean) => void;
}) {
  const t = useT();
  const [asked] = useState(unanswered);
  const [counts, setCounts] = useState<ReadonlyMap<string, number>>(() => new Map());
  const tell = useCallback(
    (row: string, titles: number) =>
      setCounts((prev) => (prev.get(row) === titles ? prev : new Map(prev).set(row, titles))),
    [],
  );
  const any = [...counts.values()].some((n) => n > 0);
  const none = !any && rails.length > 0 && counts.size >= rails.length;
  const lost = none && unanswered() !== asked;
  useEffect(() => {
    if (any) onFailed(false);
    else if (none) onFailed(lost);
  }, [any, none, lost, onFailed]);

  return (
    <RowCountContext.Provider value={tell}>
      {none && !failed && !lost && <p className="empty-note">{t("Nothing found here.")}</p>}
      {/* Out of sight while an attempt after a failed one is under way. */}
      <div className={failed ? "hidden" : "contents"}>
        {rails.map((r) => {
          if (r.kind === "spotlight") {
            return <SpotlightSection key={r.id} spotlight={r.spotlight} genreId={r.genreId} />;
          }
          if (r.kind === "topic") {
            return <TopicSection key={r.id} topic={r.topic} mediaType={r.mediaType} />;
          }
          return <RailSection key={r.id} filter={filter} rail={r} />;
        })}
      </div>
    </RowCountContext.Provider>
  );
}
