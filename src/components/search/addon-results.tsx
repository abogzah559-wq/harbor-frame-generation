import { useArabicMeta } from "@/lib/arabic-meta";
import { FitText } from "@/components/fit-text";
import { PictureImg } from "@/components/picture";
import { t } from "@/lib/i18n";
import { Blocks, Star } from "lucide-react";
import type { AddonResultGroup } from "@/lib/search-addons";
import type { Meta } from "@/lib/cinemeta";
import { Poster, usePosterChain } from "@/components/poster";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";

export function AddonResults({ groups, onClose }: { groups: AddonResultGroup[]; onClose: () => void }) {
  if (groups.length === 0) return null;
  return (
    <section className="flex flex-col gap-6">
      <h3 className="mb-3 text-heading font-bold text-ink">
        {t("From your addons")}
      </h3>
      {groups.map((g) => (
        <AddonGroup key={g.id} group={g} onClose={onClose} />
      ))}
    </section>
  );
}

function AddonGroup({ group, onClose }: { group: AddonResultGroup; onClose: () => void }) {
  return (
    <div>
      <div className="mb-2.5 flex items-center gap-2">
        {group.logo ? (
          <PictureImg
            src={group.logo}
            className="h-5 w-5 shrink-0 rounded-md object-contain"
          />
        ) : (
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-elevated text-ink-subtle">
            <Blocks size={12} strokeWidth={2} />
          </span>
        )}
        <FitText data-no-translate className="text-label font-semibold text-ink-muted">{group.name}</FitText>
      </div>
      <div className="grid gap-1">
        {group.metas.map((m) => (
          <AddonResultRow key={m.id} meta={m} onClose={onClose} />
        ))}
      </div>
    </div>
  );
}

function AddonResultRow({ meta: given, onClose }: { meta: Meta; onClose: () => void }) {
  const meta = useArabicMeta(given, true);
  const { openMeta } = useView();
  const { settings } = useSettings();
  const poster = usePosterChain(
    settings.rpdbKey,
    meta.id,
    meta.poster,
    meta.type === "series" ? "series" : "movie",
  );
  return (
    <button
      onClick={() => {
        openMeta(meta);
        onClose();
      }}
      className="group -mx-3 flex items-center gap-4 rounded-lg px-3 py-2.5 text-start transition-colors hover:bg-elevated"
    >
      <div className="h-[96px] w-[64px] shrink-0 overflow-hidden rounded-md ring-1 ring-edge-soft">
        <Poster
          src={poster.src}
          onError={poster.onError}
          seed={meta.id}
          ratio="portrait"
          className="block h-full w-full"
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <FitText lines={2} data-no-translate className="text-subtitle font-semibold text-ink">{meta.name}</FitText>
        <div className="flex items-center gap-2 text-body text-ink-muted">
          {meta.releaseInfo && <span>{meta.releaseInfo}</span>}
          {meta.releaseInfo && meta.imdbRating && (
            <span aria-hidden className="h-1 w-1 rounded-full bg-ink-subtle" />
          )}
          {meta.imdbRating && (
            <span className="flex items-center gap-1 text-ink">
              <Star size={13} className="text-amber-400" fill="currentColor" strokeWidth={0} />
              {meta.imdbRating}
            </span>
          )}
        </div>
        {meta.description && (
          <span className="line-clamp-2 text-body text-ink-muted">
            {meta.description}
          </span>
        )}
      </div>
    </button>
  );
}
