import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { FitText } from "@/components/fit-text";
import { AwardLogo, laurelColorFor } from "@/components/icons/award-logo";
import { Laurel } from "@/components/icons/laurel";
import { awardSourceMeta, findAnyAwardWins, parseAwardYear } from "@/lib/anime-awards";
import type { Meta } from "@/lib/cinemeta";
import { awardSummary, useAwards, type AwardType } from "@/lib/providers/wikidata";
import { mergeBundledAwards } from "@/lib/awards-history";
import { animeAwardTitle, awardCategory, awardNominations, awardTitle, awardWins } from "@/lib/i18n/awards";
import { useT, t as uiText } from "@/lib/i18n";

export function MetaAwardsCorner({ meta, imdbId, at = "bottom-10 end-10" }: { meta: Meta; imdbId?: string | null; at?: string }) {
  const isAnime = meta.id.startsWith("kitsu:") || meta.id.startsWith("mal:");
  if (isAnime) return <AnimeCorner name={meta.name} year={parseAwardYear(meta.releaseInfo)} at={at} />;
  return <ClassicCorner imdbId={imdbId ?? null} name={meta.name} year={parseAwardYear(meta.releaseInfo)} at={at} />;
}

type CornerTier = "full" | "compact" | "hidden";

function useHostTier() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [tier, setTier] = useState<CornerTier>("full");
  useLayoutEffect(() => {
    let host = ref.current?.offsetParent as HTMLElement | null;
    while (host && host.clientWidth < 340 && host.offsetParent) {
      host = host.offsetParent as HTMLElement;
    }
    if (!host) return;
    const check = () => {
      const w = host.clientWidth;
      setTier(w >= 820 ? "full" : w >= 520 ? "compact" : "hidden");
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(host);
    return () => ro.disconnect();
  }, []);
  return { ref, tier };
}

function AnimeCorner({ name, year, at }: { name: string; year?: number; at: string }) {
  const t = useT();
  const { ref, tier } = useHostTier();
  const wins = findAnyAwardWins(name, year);
  if (wins.length === 0 || tier === "hidden") return null;
  const top = wins[0];
  const src = awardSourceMeta(top.source);
  const compact = tier === "compact";
  const subline = `${top.isAOTY ? t("Anime of the Year") : awardCategory(top.categoryName)} ${top.year}`;
  const otherWins = wins.length - 1;
  return (
    <div
      ref={ref}
      className={`pointer-events-none absolute z-10 flex max-w-[44%] items-center justify-end gap-3 text-end ${at}`}
      title={wins.map((w) => `${animeAwardTitle(w.source)} ${w.year} · ${awardCategory(w.categoryName)}`).join("\n")}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <FitText lines={2} className={`font-bold text-ink-muted ${compact ? "text-micro" : "text-caption"}`}>
          {compact ? t("Award Winner") : `${animeAwardTitle(top.source)} · ${t("Winner")}`}
        </FitText>
        {!compact && <FitText lines={2} className="text-label font-semibold text-ink/85">{subline}</FitText>}
        {!compact && otherWins > 0 && (
          <FitText className="text-caption text-ink-subtle">{t("+{n} more awards", { n: otherWins })}</FitText>
        )}
      </div>
      <span className="shrink-0 text-accent">
        <Laurel size={compact ? 48 : 68}>
          <img
            src={src.iconSmall}
            alt=""
            className={`object-contain ${compact ? "h-5 w-5" : "h-7 w-7"} ${top.source === "animation_kobe" ? "brightness-0 invert" : ""}`}
            draggable={false}
          />
        </Laurel>
      </span>
    </div>
  );
}

function ClassicCorner({ imdbId, name, year, at }: { imdbId: string | null; name: string; year?: number; at: string }) {
  const t = useT();
  const { ref, tier } = useHostTier();
  const live = useAwards(imdbId ?? undefined);
  const awards = useMemo(() => mergeBundledAwards(live, name, year), [live, name, year]);
  const summary = useMemo(() => awardSummary(awards).slice(0, 2), [awards]);
  if (summary.length === 0 || tier === "hidden") return null;
  const top = summary[0];
  const won = top.wins > 0;
  const compact = tier === "compact";
  const lines = summary
    .filter((item) => item.wins > 0 || item.nominations > 0)
    .map((item) => (item.wins > 0 ? awardWins(item.type, item.wins) : awardNominations(item.type, item.nominations)));
  const headline = compact
    ? won ? t("Award Winner") : t("Award Nominee")
    : `${awardTitle(top.type)} · ${won ? t("Winner") : t("Nominee")}`;
  const laurelTint = laurelColorFor(top.type);
  return (
    <div
      ref={ref}
      className={`pointer-events-none absolute z-10 flex max-w-[44%] items-center justify-end gap-3 text-end ${at}`}
      title={lines.join(" · ")}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <FitText lines={2} className={`font-bold text-ink-muted ${compact ? "text-micro" : "text-caption"}`}>
          {headline}
        </FitText>
        {!compact &&
          lines.slice(0, 2).map((l, i) => (
            <FitText key={i} lines={2} className="text-label font-medium text-ink/85">
              {uiText(l)}
            </FitText>
          ))}
      </div>
      <span
        className="shrink-0 text-accent"
        style={laurelTint ? { color: laurelTint } : undefined}
      >
        {won ? (
          <Laurel size={compact ? 48 : 68}>
            <AwardLogo type={top.type as AwardType} size={compact ? 18 : 24} />
          </Laurel>
        ) : (
          <span
            className={`flex items-center justify-center opacity-85 ${compact ? "h-11 w-11" : "h-16 w-16"}`}
          >
            <AwardLogo type={top.type as AwardType} size={compact ? 26 : 36} />
          </span>
        )}
      </span>
    </div>
  );
}
