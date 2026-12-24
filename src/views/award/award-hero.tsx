import { useMemo } from "react";
import { AwardLogo } from "@/components/icons/award-logo";
import { Kashida } from "@/components/kashida";
import { Laurel } from "@/components/icons/laurel";
import { Picture } from "@/components/picture";
import { AWARD_CATALOG } from "@/lib/awards-catalog";
import type { Meta } from "@/lib/cinemeta";
import type { AwardType } from "@/lib/providers/wikidata";
import { useT } from "@/lib/i18n";
import { awardTitle } from "@/lib/i18n/awards";

const SLOTS = 10;

export function AwardHero({ type, tint, films }: { type: AwardType; tint: string; films: Meta[] }) {
  const t = useT();
  const meta = AWARD_CATALOG[type];

  const tiles = useMemo(() => {
    const imgs: string[] = [];
    for (const f of films) {
      const u = f.background ?? f.poster;
      if (u && !imgs.includes(u)) imgs.push(u);
      if (imgs.length >= SLOTS) break;
    }
    if (imgs.length < 3) return [];
    return Array.from({ length: SLOTS }, (_, i) => imgs[i % imgs.length]);
  }, [films]);

  const baseGradient = `radial-gradient(ellipse at 16% 26%, ${tint}24 0%, transparent 56%), radial-gradient(ellipse at 84% 72%, ${tint}18 0%, transparent 60%), linear-gradient(180deg, var(--color-canvas) 0%, color-mix(in oklab, var(--color-elevated) 62%, var(--color-canvas)) 100%)`;

  return (
    <header
      data-tauri-drag-region
      className="harbor-bleed-stremio relative flex min-h-[clamp(400px,42vh,620px)] items-end overflow-hidden pb-12 pt-28"
      style={{ backgroundImage: baseGradient }}
    >
      {tiles.length > 0 && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 grid grid-cols-5 grid-rows-2 gap-2"
        >
          {tiles.map((src, i) => (
            <div key={i} className="relative overflow-hidden">
              <Picture owner={src} sources={[src]} />
            </div>
          ))}
        </div>
      )}

      <div aria-hidden className="harbor-scrim-side pointer-events-none absolute inset-0" />
      <div aria-hidden className="harbor-scrim-bottom pointer-events-none absolute inset-x-0 -bottom-px h-3/4" />
      <div className="relative z-10 flex w-full items-end justify-between gap-12 px-gutter">
        <div className="flex max-w-[min(820px,60vw)] flex-col">
          <span className="text-field font-medium text-ink-muted">{t("Film & TV awards")}</span>
          <h1 className="font-display text-[clamp(44px,5vw,104px)] font-bold leading-[1.45] text-ink">
            <Kashida>{awardTitle(type)}</Kashida>
          </h1>
          {meta.founded > 0 && (
            <p className="text-field font-medium text-ink">
              {t("Founded {year}", { year: meta.founded })}
              <span className="mx-3 opacity-40">·</span>
              <span style={{ color: tint }}>
                {t("{n} years", { n: new Date().getFullYear() - meta.founded })}
              </span>
            </p>
          )}
          <p className="mt-4 text-subtitle leading-[1.75] text-ink-muted">{t(meta.description)}</p>
          {meta.tagline && <p className="mt-4 text-label text-ink-subtle">{t(meta.tagline)}</p>}
        </div>
        <div
          className="hidden origin-bottom-left items-center justify-center drop-shadow-[0_6px_28px_rgba(0,0,0,0.55)] ltr:origin-bottom-right lg:flex min-[2200px]:scale-[1.35]"
          style={{ color: tint }}
        >
          <Laurel size={210}>
            <AwardLogo type={type} size={86} />
          </Laurel>
        </div>
      </div>
    </header>
  );
}
