import { Blocks, Check, ChevronRight } from "lucide-react";
import { FitText } from "@/components/fit-text";
import { PictureImg } from "@/components/picture";
import type { AddonHit } from "@/lib/search-addon-index";
import { useT } from "@/lib/i18n";
import { useView } from "@/lib/view";

export function AddonHits({ hits, onClose }: { hits: AddonHit[]; onClose: () => void }) {
  const { openAddonDetail } = useView();
  const t = useT();
  if (hits.length === 0) return null;
  return (
    <section className="flex flex-col">
      <h3 className="mb-3 text-heading font-bold text-ink">
        {t("Addons")}
      </h3>
      <div className="grid gap-1.5">
        {hits.map((a) => (
          <button
            key={a.id}
            onClick={() => {
              openAddonDetail(a.id);
              onClose();
            }}
            className="group -mx-3 flex items-center gap-4 rounded-lg px-3 py-2.5 text-start transition-colors hover:bg-elevated"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-elevated ring-1 ring-edge-soft">
              {a.logo ? (
                <PictureImg src={a.logo} className="h-8 w-8 object-contain" />
              ) : (
                <Blocks size={20} className="text-ink-subtle" strokeWidth={1.9} />
              )}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <div className="flex items-center gap-2">
                <FitText lines={2} data-no-translate className="text-subtitle font-semibold text-ink">{a.name}</FitText>
                {a.installed && (
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-caption font-semibold text-accent">
                    <Check size={10} strokeWidth={3} />
                    {t("Installed")}
                  </span>
                )}
              </div>
              {a.blurb && (
                <span className="line-clamp-1 text-body text-ink-muted">{t(a.blurb)}</span>
              )}
            </div>
            <ChevronRight size={18} className="dir-icon shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
          </button>
        ))}
      </div>
    </section>
  );
}
