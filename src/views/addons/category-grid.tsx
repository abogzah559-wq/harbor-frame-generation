import streamsIcon from "@/assets/category/streams.webp";
import catalogsIcon from "@/assets/category/catalogs.webp";
import subtitlesIcon from "@/assets/category/subtitles.webp";
import animeIcon from "@/assets/category/anime.webp";
import sportsIcon from "@/assets/category/sports.webp";
import livetvIcon from "@/assets/category/livetv.webp";
import { useT } from "@/lib/i18n";

const CATEGORY_TILES: Array<{
  cat: string;
  title: string;
  blurb: string;
  accent: string;
  icon: string;
}> = [
  { cat: "http+streams", title: "Streaming", blurb: "Where your video comes from", accent: "from-amber-500/40 to-orange-600/30", icon: streamsIcon },
  { cat: "metadata", title: "Catalogs", blurb: "Posters, ratings, lists", accent: "from-blue-500/40 to-indigo-600/30", icon: catalogsIcon },
  { cat: "subtitles", title: "Subtitles", blurb: "Captions in your language", accent: "from-violet-500/40 to-fuchsia-600/30", icon: subtitlesIcon },
  { cat: "anime", title: "Anime", blurb: "Kitsu, MAL, season-aware", accent: "from-rose-500/40 to-pink-600/30", icon: animeIcon },
  { cat: "torrents", title: "Torrents", blurb: "P2P sources, debrid-ready", accent: "from-emerald-500/40 to-teal-600/30", icon: sportsIcon },
  { cat: "live+tv", title: "Live TV", blurb: "OTA channels + IPTV", accent: "from-cyan-500/40 to-sky-600/30", icon: livetvIcon },
];

export function CategoryGrid({ onCategorySelect }: { onCategorySelect: (cat: string) => void }) {
  const t = useT();
  return (
    <section>
      <header className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2 className="section-title">{t("Browse by category")}</h2>
          <p className="mt-1 text-body text-ink-muted">
            {t("Six places to start. Tap one and we'll filter the catalog for you.")}
          </p>
        </div>
      </header>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 2xl:grid-cols-6">
        {CATEGORY_TILES.map((tile) => (
          <div
            key={tile.cat}
            role="button"
            tabIndex={0}
            onClick={() => onCategorySelect(tile.cat)}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onCategorySelect(tile.cat)}
            className="group relative border border-edge-soft hover:border-edge flex h-[132px] cursor-pointer overflow-hidden rounded-xl"
          >
            <div className={`absolute inset-0 bg-gradient-to-br ${tile.accent}`} />
            <div className="absolute inset-0 bg-gradient-to-t from-canvas/85 via-canvas/30 to-transparent" />
            <img
              src={tile.icon}
              alt=""
              aria-hidden
              draggable={false}
              className="pointer-events-none absolute end-4 top-4 h-12 w-12 select-none opacity-60"
            />
            <div className="relative flex flex-1 flex-col justify-end p-4">
              <h4 className="text-subtitle font-bold text-ink">
                {t(tile.title)}
              </h4>
              <p className="text-body text-ink-muted">{t(tile.blurb)}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
