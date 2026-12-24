import { genreById, genresOf } from "@/lib/feed/tags";
import type { TmdbDetail } from "@/lib/providers/tmdb";
import { useParental } from "@/lib/parental";
import { useView } from "@/lib/view";
import { useT, formatNumber } from "@/lib/i18n";
import { countryName, languageName } from "@/lib/i18n/format";
import { formatAirDate } from "@/lib/dates";

const ANIME_ROW_BY_GENRE: Record<string, string> = {
  Action: "genre-action",
  Adventure: "genre-action",
  Romance: "genre-romance",
  "Slice of Life": "genre-slice",
  Mecha: "genre-mecha",
  Fantasy: "genre-fantasy",
  "Science Fiction": "genre-scifi",
  "Sci-Fi": "genre-scifi",
  "Sci-Fi & Fantasy": "genre-fantasy",
  Psychological: "genre-psych",
  Thriller: "genre-psych",
  Horror: "genre-horror",
  Supernatural: "genre-horror",
};

function focusAnimeRow(key: string) {
  window.dispatchEvent(
    new CustomEvent("harbor:anime-focus-row", { detail: { anchor: `row:${key}` } }),
  );
}

export function InfoBlock({ detail, isAnime = false }: { detail: TmdbDetail; isAnime?: boolean }) {
  const { locked, hiddenTabs } = useParental();
  const t = useT();
  const { openFilter, setView } = useView();
  const mediaType: "movie" | "tv" = detail.kind === "tv" ? "tv" : "movie";

  const fmtMoney = (n?: number) =>
    n && n > 0 ? `$${(n / 1_000_000).toFixed(n >= 1_000_000_000 ? 2 : 0)}${n >= 1_000_000_000 ? "B" : "M"}` : null;

  const networkChips = detail.networksRich.slice(0, 4).map((n) => ({
    label: n.name,
    onClick: () => openFilter({ kind: "network", mediaType, name: n.name, id: n.id }),
  }));
  const studioChips = detail.productionCompaniesRich.slice(0, 3).map((c) => ({
    label: c.name,
    onClick: () => openFilter({ kind: "studio", mediaType, name: c.name, id: c.id }),
  }));
  const countryChips = detail.productionCountriesRich.map(({ iso, name }) => {
    const label = countryName(iso, name);
    return { label, onClick: () => openFilter({ kind: "country", mediaType, name: label, iso }) };
  });
  const langChips = detail.spokenLanguagesRich.slice(0, 1).map(({ iso, name }) => {
    const label = languageName(iso, name);
    return { label, onClick: () => openFilter({ kind: "language", mediaType, name: label, iso }) };
  });
  const genreChips = isAnime && !(locked && hiddenTabs.anime)
    ? detail.genres.map((name) => ({
        label: t(name),
        onClick: () => {
          setView("anime");
          const anchor = ANIME_ROW_BY_GENRE[name];
          if (anchor) window.setTimeout(() => focusAnimeRow(anchor), 60);
        },
      }))
    : genresOf(mediaType, detail).map(({ id, name }) => ({
        label: t(name),
        // A genre TMDB does not have ("Biography") has no page to open. Names that did not
        // come from TMDB are Cinemeta's own, and its lists go by them.
        onClick: id == null ? undefined : () => openFilter({ kind: "genre", mediaType, name: (detail.genresRich && genreById(mediaType, id)) ?? name, id }),
      }));

  type Row = { label: string } & (
    | { kind: "text"; value: string }
    | { kind: "chips"; chips: Array<{ label: string; onClick?: () => void }> }
  );

  const rows: Array<Row | null> = [
    detail.status ? { label: t("Status"), kind: "text", value: t(detail.status) } : null,
    detail.kind === "tv" && detail.numberOfSeasons > 0
      ? {
          // An entry of an anime is one season; the page says above which of how many.
          label: t(isAnime ? "Episodes" : "Seasons"),
          kind: "text",
          value: [!isAnime && detail.numberOfSeasons, t("{n} episodes", { n: detail.numberOfEpisodes })].filter(Boolean).join(" · "),
        }
      : null,
    detail.kind === "tv" && detail.firstAirDate
      ? { label: t("First aired"), kind: "text", value: formatAirDate(detail.firstAirDate) }
      : null,
    detail.kind === "tv" && detail.lastAirDate
      ? { label: t("Last aired"), kind: "text", value: formatAirDate(detail.lastAirDate) }
      : null,
    networkChips.length > 0 ? { label: t("Networks"), kind: "chips", chips: networkChips } : null,
    studioChips.length > 0 ? { label: t("Studio"), kind: "chips", chips: studioChips } : null,
    countryChips.length > 0 ? { label: t("Country"), kind: "chips", chips: countryChips } : null,
    langChips.length > 0
      ? { label: t("Original language"), kind: "chips", chips: langChips }
      : null,
    detail.originalTitle && detail.originalTitle !== detail.title
      ? { label: t("Original title"), kind: "text", value: detail.originalTitle }
      : null,
    genreChips.length > 0 ? { label: t("Genres"), kind: "chips", chips: genreChips } : null,
    fmtMoney(detail.budget) != null
      ? { label: t("Budget"), kind: "text", value: fmtMoney(detail.budget)! }
      : null,
    fmtMoney(detail.revenue) != null
      ? { label: t("Revenue"), kind: "text", value: fmtMoney(detail.revenue)! }
      : null,
    detail.rating
      ? {
          label: t("Rating"),
          kind: "text",
          value: detail.voteCount > 0 ? `${detail.rating} · ${t("{n} votes", { n: formatNumber(detail.voteCount) })}` : `${detail.rating}`,
        }
      : null,
  ];
  const filtered = rows.filter((r): r is Row => r !== null);

  if (filtered.length === 0) return null;

  return (
    <div className="border-t border-edge-soft pt-12">
      <h3 className="mb-6 section-title">{t("Information")}</h3>
      <dl className="grid grid-cols-1 gap-x-12 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((row) => (
          <div key={row.label} className="flex flex-col gap-1.5">
            <dt className="text-body font-medium text-ink-subtle">
              {row.label}
            </dt>
            <dd className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-field text-ink">
              {row.kind === "text"
                ? row.value
                : row.chips.map((c, i) => (
                    <span key={c.label} className="flex items-center">
                      {c.onClick ? (
                        <button
                          type="button"
                          onClick={c.onClick}
                          className="rounded-md text-ink underline-offset-4 transition-colors hover:text-accent hover:underline"
                        >
                          {c.label}
                        </button>
                      ) : (
                        c.label
                      )}
                      {i < row.chips.length - 1 && (
                        <span className="ms-1.5 text-ink-subtle">·</span>
                      )}
                    </span>
                  ))}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
