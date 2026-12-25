import { useMemo, type ReactNode } from "react";
import { Picture } from "@/components/picture";
import { TitlePlate } from "@/components/title-plate";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import { useView } from "@/lib/view";

/** `notice` stands in the place of the cards when they could not come. */
export function KidsHero({ featured, notice }: { featured: Meta[]; notice?: ReactNode }) {
  const t = useT();
  const { openMeta } = useView();

  const cards = useMemo(() => {
    const usable = featured.filter((m) => m.background || m.poster);
    const arr = usable.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr.slice(0, 5);
  }, [featured]);

  return (
    <section className="harbor-bleed-stremio relative h-[round(72vh,4px)] min-h-[620px] overflow-hidden bg-canvas">
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: "url(/kids/kidbgsvg.svg)",
          backgroundSize: "cover",
          backgroundPosition: "right 24px",
          backgroundRepeat: "no-repeat",
        }}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-canvas via-canvas/55 to-transparent" />

      <div className="relative flex h-full flex-col items-center justify-end gap-5 px-8 pb-[17vh] min-[2200px]:pb-[22vh]">
        <div className="flex flex-col items-center gap-1 text-center">
          <span className="text-body font-bold text-ink-muted">
            {t("Just for kids")}
          </span>
          <h1
            className="text-[clamp(34px,3.2vw,76px)] font-bold leading-[1.2] tracking-tight text-ink"
            style={{ fontFamily: '"Fredoka", "Baloo 2", system-ui, sans-serif' }}
          >
            {t("What should we watch?")}
          </h1>
        </div>
        <div className="flex w-full flex-nowrap items-end justify-center gap-3.5">
          {cards.length === 0
            ? notice || Array.from({ length: 5 }).map((_, i) => <KidsHeroSkeleton key={i} />)
            : cards.map((m, i) => (
                <KidsHeroCard key={m.id} meta={m} index={i} onOpen={() => openMeta(m)} />
              ))}
        </div>
      </div>
    </section>
  );
}

function KidsHeroCard({
  meta,
  index,
  onOpen,
}: {
  meta: Meta;
  index: number;
  onOpen: () => void;
}) {
  const art = upsizeCard(meta.background) || meta.poster;

  return (
    <button
      type="button"
      onClick={onOpen}
      style={{ animationDelay: `${index * 70}ms` }}
      className="kids-card group relative aspect-[16/9] min-w-0 max-w-[clamp(212px,10.8vw,300px)] flex-1 overflow-hidden rounded-xl bg-surface shadow-[0_16px_40px_-14px_rgba(20,40,60,0.45)] ring-2 ring-white transition duration-300 ease-out hover:-translate-y-1.5 hover:shadow-[0_24px_50px_-14px_rgba(20,40,60,0.55)] active:scale-[0.98]"
    >
      {art && (
        <Picture owner={meta.id} sources={[art, meta.poster]} />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
      <TitlePlate meta={meta} size="tile" as="h3" white className="absolute! inset-x-2.5 bottom-2.5 w-auto!" />
    </button>
  );
}

function KidsHeroSkeleton() {
  return (
    <div className="aspect-[16/9] min-w-0 max-w-[clamp(212px,10.8vw,300px)] flex-1 animate-pulse rounded-xl bg-white/40 ring-2 ring-white/60" />
  );
}

function upsizeCard(url?: string): string | undefined {
  return url ? url.replace("/t/p/w780/", "/t/p/w500/") : url;
}
