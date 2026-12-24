import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Kashida } from "@/components/kashida";
import { useT, t as uiText } from "@/lib/i18n";
import { MOVIE_GENRES } from "@/lib/feed/tags";
import { useEscape } from "@/lib/use-escape";
import { useView, type MetaFilter } from "@/lib/view";
import { runtimeRange } from "./rails-config";

export function Header({ filter }: { filter: MetaFilter }) {
  const t = useT();
  const { kicker, title, subtitle } = describe(filter, t);
  return (
    <div className="relative px-gutter pb-10 pt-28">
      <p className="text-field font-medium text-ink-muted">{kicker}</p>
      {filter.kind === "genre" ? (
        <GenreSwitcher activeName={title} mediaType={filter.mediaType} />
      ) : (
        <h1 className="page-title mt-1 text-ink">
          <Kashida>{uiText(title)}</Kashida>
        </h1>
      )}
      <p className="mt-2.5 max-w-[80ch] text-field text-ink-muted">{subtitle}</p>
      {filter.kind === "country" && <MediaTypeToggle filter={filter} />}
    </div>
  );
}

function MediaTypeToggle({ filter }: { filter: MetaFilter }) {
  const t = useT();
  const { openFilter } = useView();
  const set = (mediaType: "movie" | "tv") => {
    if (mediaType === filter.mediaType) return;
    openFilter({ ...filter, mediaType });
  };
  return (
    <div className="mt-5 inline-flex gap-1 rounded-pill bg-elevated/50 p-1 ring-1 ring-edge-soft/60">
      {(["tv", "movie"] as const).map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => set(m)}
          className={`chip chip-quiet ${filter.mediaType === m ? "chip-on" : ""}`}
        >
          {m === "tv" ? t("Shows") : t("Movies")}
        </button>
      ))}
    </div>
  );
}

function GenreSwitcher({
  activeName,
  mediaType,
}: {
  activeName: string;
  mediaType: "movie" | "tv";
}) {
  const t = useT();
  const { openFilter } = useView();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open]);
  useEscape(open, () => setOpen(false));
  const names = Object.keys(MOVIE_GENRES);
  return (
    <div ref={wrapRef} className="relative mt-1 flex w-fit">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="group inline-flex items-center gap-3 rounded-2xl text-start transition-colors"
      >
        <span className="page-title text-ink">
          <Kashida>{t(activeName)}</Kashida>
        </span>
        <span
          className={`flex h-10 w-10 items-center justify-center rounded-full border border-edge-soft text-ink-muted transition-[transform,background-color,color] ${
            open ? "rotate-180 bg-elevated text-ink" : "group-hover:bg-elevated/70 group-hover:text-ink"
          }`}
        >
          <ChevronDown size={18} strokeWidth={2.2} />
        </span>
      </button>
      {open && (
        <div className="absolute start-0 top-[calc(100%+12px)] z-30 harbor-list-fade grid max-h-[min(480px,60vh)] w-[440px] grid-cols-2 gap-1 overflow-y-auto rounded-xl border border-edge bg-elevated p-1.5 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.55)]">
          {names.map((name) => {
            const isActive = name === activeName;
            return (
              <button
                key={name}
                type="button"
                onClick={() => {
                  setOpen(false);
                  openFilter({ kind: "genre", mediaType, name, id: MOVIE_GENRES[name] });
                }}
                className={`rounded-lg px-3.5 py-2.5 text-start text-label font-medium transition-colors ${
                  isActive
                    ? "bg-accent/15 text-accent"
                    : "text-ink-muted hover:bg-ink/6 hover:text-ink"
                }`}
              >
                {t(name)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function describe(
  f: MetaFilter,
  t: (key: string, vars?: Record<string, string | number>) => string,
): {
  kicker: string;
  title: string;
  subtitle: string;
} {
  const mediaWord = f.mediaType === "movie" ? t("Movies") : t("Shows");
  if (f.kind === "year") {
    return {
      kicker: f.mediaType === "movie" ? t("Movies") : t("TV Shows"),
      title: `${f.value}`,
      subtitle: t("The best {media} of {year}.", { media: mediaWord, year: f.value }),
    };
  }
  if (f.kind === "runtime") {
    const range = runtimeRange(f.value);
    return {
      kicker: t("Runtime"),
      title: t("Around {min} min", { min: f.value }),
      subtitle: t("{media} between {lo} and {hi} minutes long.", { media: mediaWord, lo: range.lo, hi: range.hi }),
    };
  }
  if (f.kind === "studio") {
    return {
      kicker: t("Studio"),
      title: f.name,
      subtitle: t("{media} made by {name}.", { media: mediaWord, name: f.name }),
    };
  }
  if (f.kind === "country") {
    return {
      kicker: t("Country"),
      title: t(f.name),
      subtitle: t("The best {media} from {name}.", { media: mediaWord, name: t(f.name) }),
    };
  }
  if (f.kind === "language") {
    return {
      kicker: t("Language"),
      title: t(f.name),
      subtitle: t("Movies and shows made in {name}.", { name: t(f.name) }),
    };
  }
  if (f.kind === "network") {
    return {
      kicker: t("Network"),
      title: f.name,
      subtitle: t("Shows from {name}, new and old.", { name: f.name }),
    };
  }
  return {
    kicker: f.mediaType === "movie" ? t("Genre") : t("TV Genre"),
    title: f.name,
    subtitle: t("The best {genre} {media}, new and old.", { genre: t(f.name), media: mediaWord }),
  };
}
