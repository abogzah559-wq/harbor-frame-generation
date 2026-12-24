import { ArrowUpRight, Search, Trophy, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { BackToTop } from "@/components/back-to-top";
import { Kashida } from "@/components/kashida";
import {
  readAnimeAwardSource,
  type AnimeAwardCategory,
  type AwardSourceId,
} from "@/lib/anime-awards";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { useT, formatNumber } from "@/lib/i18n";
import { animeAwardTitle, awardCategory, awardWinner } from "@/lib/i18n/awards";
import { arabicAwareMatch } from "@/lib/iptv/rtl";

const SOURCE_TINTS: Record<AwardSourceId, string> = {
  crunchyroll: "#f47521",
  taaf: "#e91e63",
  jmaf: "#c41e3a",
  r_anime: "#ff4500",
  animation_kobe: "#8a6a3b",
};

export function AnimeAwardView({ sourceId }: { sourceId: AwardSourceId }) {
  const t = useT();
  const data = useMemo(() => readAnimeAwardSource(sourceId), [sourceId]);
  const scrollRef = useRef<HTMLElement>(null);
  const [year, setYear] = useState<number | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
    setYear(null);
    setQuery("");
  }, [sourceId]);

  const tint = SOURCE_TINTS[sourceId] ?? "#E8AA6C";
  const totalWins = data.categories.reduce((n, c) => n + c.winners.length, 0);

  const filteredCategories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.categories
      .map((c) => ({
        ...c,
        winners: c.winners.filter((w) => {
          if (year !== null && w.year !== year) return false;
          return !q || [w.title, awardWinner(w.title), c.name, awardCategory(c.name)].some((s) => arabicAwareMatch(s, q));
        }),
      }))
      .filter((c) => c.winners.length > 0);
  }, [data.categories, year, query]);

  const filtered = year !== null || query.trim().length > 0;
  const noResults = filtered && filteredCategories.length === 0;

  return (
    <main ref={scrollRef} className="relative h-full overflow-y-auto bg-canvas">
      <Banner data={data} tint={tint} totalWins={totalWins} />

      <div className="relative flex flex-col gap-10 px-gutter pb-24 pt-8">
        {data.categories.length === 0 ? (
          <p className="empty-note">
            {t("No data shipped for this award yet.")}
          </p>
        ) : (
          <>
            <FilterBar
              year={year}
              years={data.years}
              onYear={setYear}
              query={query}
              onQuery={setQuery}
              tint={tint}
            />

            {noResults && (
              <p className="empty-note">
                {t("No winners match these filters.")}{" "}
                <button
                  type="button"
                  onClick={() => {
                    setYear(null);
                    setQuery("");
                  }}
                  className="text-ink underline-offset-4 hover:underline"
                >
                  {t("Clear filters")}
                </button>
              </p>
            )}

            <div className="flex flex-col gap-10">
              {filteredCategories.map((c) => (
                <CategoryBlock key={c.key} category={c} tint={tint} />
              ))}
            </div>
          </>
        )}
      </div>

      <BackToTop scrollRef={scrollRef} />
    </main>
  );
}

function Banner({
  data,
  tint,
  totalWins,
}: {
  data: ReturnType<typeof readAnimeAwardSource>;
  tint: string;
  totalWins: number;
}) {
  const t = useT();
  const yearSpan =
    data.years.length === 0
      ? ""
      : data.years.length === 1
        ? String(data.years[0])
        : `${data.years[data.years.length - 1]}–${data.years[0]}`;
  return (
    <section className="harbor-bleed-stremio relative overflow-hidden">
      <div
        aria-hidden
        className="absolute inset-0 -z-10"
        style={{
          background: `radial-gradient(ellipse 80% 60% at 20% 0%, ${tint}22 0%, transparent 60%), radial-gradient(ellipse 70% 50% at 80% 100%, ${tint}14 0%, transparent 65%), var(--color-canvas)`,
        }}
      />
      <div className="relative flex items-center gap-10 px-gutter pb-10 pt-32">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="flex items-center gap-2 text-field font-medium" style={{ color: tint }}>
            <Trophy size={16} />
            {t("Anime award")}
          </span>
          <h1 className="font-display text-[clamp(38px,4.2vw,84px)] font-bold leading-[1.45] text-ink">
            <Kashida>{animeAwardTitle(data.meta.id)}</Kashida>
          </h1>
          <p className="text-field font-medium text-ink-muted">
            {t("{n} recorded winners", { n: formatNumber(totalWins) })} · {t("{n} categories", { n: data.categories.length })}
            {yearSpan && (
              <>
                {" "}· {yearSpan}
              </>
            )}
          </p>
        </div>
        <img
          src={data.meta.icon}
          alt=""
          draggable={false}
          style={{ aspectRatio: data.meta.iconRatio }}
          className="anime-award-banner-logo order-first h-[clamp(88px,8vw,150px)] w-auto max-w-[280px] shrink-0 object-contain object-left rtl:object-right"
        />
      </div>
    </section>
  );
}

function FilterBar({
  year,
  years,
  onYear,
  query,
  onQuery,
  tint,
}: {
  year: number | null;
  years: number[];
  onYear: (y: number | null) => void;
  query: string;
  onQuery: (s: string) => void;
  tint: string;
}) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="field flex w-[min(100%,420px)] items-center gap-3 rounded-full px-5">
        <Search size={16} className="shrink-0 text-ink-subtle" />
        <input
          type="text"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder={t("Search winners or categories…")}
          className="field-bare"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQuery("")}
            className="flex h-6 w-6 items-center justify-center rounded-full text-ink-subtle hover:text-ink"
            aria-label={t("Clear search")}
          >
            <X size={13} />
          </button>
        )}
      </div>
      <div className="flex max-w-full flex-wrap gap-2">
        <YearChip active={year === null} onClick={() => onYear(null)} tint={tint}>
          {t("All years")}
        </YearChip>
        {years.map((y) => (
          <YearChip key={y} active={year === y} onClick={() => onYear(year === y ? null : y)} tint={tint}>
            {y}
          </YearChip>
        ))}
      </div>
    </div>
  );
}

function YearChip({
  active,
  onClick,
  tint,
  children,
}: {
  active: boolean;
  onClick: () => void;
  tint: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`chip ${active ? "text-canvas" : ""}`}
      style={active ? { background: tint, color: "var(--color-canvas)" } : undefined}
    >
      {children}
    </button>
  );
}

function CategoryBlock({ category, tint }: { category: AnimeAwardCategory; tint: string }) {
  const t = useT();
  return (
    <section className="grid gap-x-12 gap-y-4 border-t border-edge-soft pt-8 lg:grid-cols-[clamp(200px,18vw,340px)_minmax(0,1fr)]">
      <div className="flex flex-col gap-1 self-start lg:sticky lg:top-24">
        {category.isAOTY && (
          <span className="flex items-center gap-1.5 text-label font-semibold" style={{ color: tint }}>
            <Trophy size={14} />
            {t("Grand")}
          </span>
        )}
        <h2 className="section-title">{awardCategory(category.name)}</h2>
        <span className="text-label text-ink-muted">
          {t("{n} winners", { n: category.winners.length })}
        </span>
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))] gap-x-12">
        {category.winners.map((w, i) => (
          <WinnerRow key={`${w.year}-${w.title}-${i}`} year={w.year} title={w.title} tint={tint} />
        ))}
      </ul>
    </section>
  );
}

function WinnerRow({ year, title, tint }: { year: number; title: string; tint: string }) {
  const { settings } = useSettings();
  const { openMeta } = useView();
  const [resolving, setResolving] = useState(false);
  const clickable = !!settings.tmdbKey;
  const name = awardWinner(title);

  const onClick = async () => {
    if (!clickable || resolving) return;
    setResolving(true);
    try {
      const tv = await searchTmdb(settings.tmdbKey, title, year, "tv");
      if (tv) {
        openMeta({ id: `tmdb:tv:${tv.id}`, type: "series", name });
        return;
      }
      const movie = await searchTmdb(settings.tmdbKey, title, year, "movie");
      if (movie) {
        openMeta({ id: `tmdb:movie:${movie.id}`, type: "movie", name });
      }
    } finally {
      setResolving(false);
    }
  };

  return (
    <li className="flex items-baseline gap-4 border-b border-edge-soft py-3 text-field">
      <span className="w-11 shrink-0 font-semibold" style={{ color: tint }}>
        {year}
      </span>
      {clickable ? (
        <button
          type="button"
          onClick={onClick}
          disabled={resolving}
          className="group flex flex-1 items-center gap-1.5 text-start text-ink transition-colors hover:text-accent disabled:cursor-default disabled:opacity-60"
        >
          <span data-no-translate className="flex-1"><bdi>{name}</bdi></span>
          <ArrowUpRight
            size={13}
            className="dir-icon shrink-0 text-ink-subtle opacity-0 transition-opacity group-hover:opacity-100"
            strokeWidth={2.2}
          />
        </button>
      ) : (
        <span data-no-translate className="flex-1 text-ink"><bdi>{name}</bdi></span>
      )}
    </li>
  );
}

async function searchTmdb(
  key: string,
  title: string,
  year: number,
  type: "movie" | "tv",
): Promise<{ id: number } | null> {
  const params = new URLSearchParams({
    api_key: key,
    query: title,
    include_adult: "false",
  });
  if (type === "movie") params.set("year", String(year));
  else params.set("first_air_date_year", String(year));
  try {
    const res = await fetch(`https://api.themoviedb.org/3/search/${type}?${params}`);
    if (!res.ok) return null;
    const data: any = await res.json();
    const hit = data?.results?.[0];
    return hit?.id ? { id: hit.id } : null;
  } catch {
    return null;
  }
}
