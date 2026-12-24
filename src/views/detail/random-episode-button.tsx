import { Shuffle } from "lucide-react";
import type { Meta } from "@/lib/cinemeta";
import type { Season } from "@/lib/providers/tmdb";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { useT } from "@/lib/i18n";

function pickRandomEpisode(seasons: Season[]): { season: number; episode: number } | null {
  const today = new Date().toISOString().slice(0, 10);
  const real = seasons.filter((s) => s.seasonNumber >= 1 && s.episodeCount > 0);
  const aired = real.filter((s) => !s.airDate || s.airDate.slice(0, 10) <= today);
  const pool = aired.length > 0 ? aired : real;
  const total = pool.reduce((n, s) => n + s.episodeCount, 0);
  if (total === 0) return null;
  let r = Math.floor(Math.random() * total);
  for (const s of pool) {
    if (r < s.episodeCount) return { season: s.seasonNumber, episode: r + 1 };
    r -= s.episodeCount;
  }
  return null;
}

export function RandomEpisodeButton({ meta, seasons }: { meta: Meta; seasons: Season[] }) {
  const t = useT();
  const { openPicker } = useView();
  const { settings } = useSettings();
  const onClick = () => {
    const pick = pickRandomEpisode(seasons);
    if (!pick) return;
    openPicker(meta, pick, { autoPlay: settings.instantPlay || settings.seasonSourceLock });
  };
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t("Play a random episode")}
      title={t("Play a random episode")}
      className="flex h-10 w-10 items-center justify-center rounded-full border border-edge-soft bg-canvas/90 text-ink-muted transition-colors hover:text-ink"
    >
      <Shuffle size={16} />
    </button>
  );
}
