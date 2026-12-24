import { Star } from "lucide-react";
import { t } from "@/lib/i18n";
import { FitText } from "@/components/fit-text";

export function ListingPreview({
  name,
  author,
  blurb,
  swatch,
  coverUrl,
}: {
  name: string;
  author: string;
  blurb: string;
  swatch: string[];
  coverUrl: string | null;
}) {
  return (
    <div className="flex flex-col gap-3">
      <span className="text-label font-semibold text-ink-muted">{t("How it'll look")}</span>
      <div className="w-full max-w-[280px] overflow-hidden rounded-xl border border-edge-soft bg-surface shadow-[0_18px_40px_-24px_rgba(0,0,0,0.5)]">
        <div className="relative aspect-video w-full overflow-hidden bg-elevated">
          {coverUrl ? (
            <img src={coverUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full">
              {swatch.map((c, i) => (
                <div key={i} className="flex-1" style={{ background: c }} />
              ))}
            </div>
          )}
          <div className="absolute bottom-2 end-2 flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-caption font-semibold text-white">
            <Star size={10} className="fill-amber-300 text-amber-300" /> {t("new")}
          </div>
          <div className="absolute bottom-0 left-0 right-0 flex h-1.5">
            {swatch.map((c, i) => (
              <span key={i} className="flex-1" style={{ background: c }} />
            ))}
          </div>
        </div>
        <div className="flex min-w-0 flex-col px-4 py-3">
          <FitText className="text-label font-semibold text-ink" data-no-translate>{name || t("Your theme")}</FitText>
          <span className="truncate text-body text-ink-muted">{author || t("you")} · {t("{n} downloads", { n: 0 })}</span>
          {blurb && <span className="mt-1 line-clamp-2 text-body text-ink-muted" data-no-translate>{blurb}</span>}
        </div>
      </div>
    </div>
  );
}
