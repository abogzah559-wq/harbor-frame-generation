import { Star } from "lucide-react";
import { FitText } from "@/components/fit-text";
import type { Meta } from "@/lib/cinemeta";
import { useLocalizedOverview } from "@/lib/use-localized-overview";
import { useArabicMeta } from "@/lib/arabic-meta";
import { ResultPoster } from "./result-poster";
import { useView } from "@/lib/view";

function MetaRow({ m, onClose, index }: { m: Meta; onClose: () => void; index?: number }) {
  const { openMeta } = useView();
  const description = useLocalizedOverview(m);
  const arTitle = useArabicMeta(m).name;
  const staggered = index != null;
  return (
    <button
      onClick={() => {
        openMeta(m);
        onClose();
      }}
      style={staggered ? { animationDelay: `${Math.min(index, 8) * 55}ms` } : undefined}
      className={`group -mx-3 flex min-w-0 items-center gap-4 rounded-lg px-3 py-2.5 text-start transition-colors hover:bg-elevated ${
        staggered ? "animate-ai-reveal" : ""
      }`}
    >
      <div className="h-[96px] w-[64px] shrink-0 overflow-hidden rounded-md ring-1 ring-edge-soft">
        <ResultPoster id={m.id} poster={m.poster} className="block h-full w-full" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <FitText lines={2} data-no-translate className="text-subtitle font-semibold text-ink">{arTitle}</FitText>
        <div className="flex items-center gap-2 text-body text-ink-muted">
          {m.releaseInfo && <span>{m.releaseInfo}</span>}
          {m.releaseInfo && m.imdbRating && (
            <span aria-hidden className="h-1 w-1 rounded-full bg-ink-subtle" />
          )}
          {m.imdbRating && (
            <span className="flex items-center gap-1 text-ink">
              <Star size={13} className="text-amber-400" fill="currentColor" strokeWidth={0} />
              {m.imdbRating}
            </span>
          )}
        </div>
        {description && (
          <span className="line-clamp-2 text-body text-ink-muted">
            {description}
          </span>
        )}
      </div>
    </button>
  );
}

export function MetaList({
  title,
  items,
  onClose,
  stagger = false,
}: {
  title?: string;
  items: Meta[];
  onClose: () => void;
  stagger?: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <section className="min-w-0">
      {title && (
        <h3 data-no-translate className="mb-3 text-heading font-bold text-ink">
          {title}
        </h3>
      )}
      <div className="grid min-w-0 gap-1">
        {items.map((m, i) => (
          <MetaRow key={m.id} m={m} onClose={onClose} index={stagger ? i : undefined} />
        ))}
      </div>
    </section>
  );
}
