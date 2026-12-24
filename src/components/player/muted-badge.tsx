import { VolumeX } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { PlayerSnapshot } from "@/lib/player/bridge";

/** Stays on screen for as long as the player is silent. With the controls up,
 *  the volume button already shows it. */
export function MutedBadge({ snap, hidden }: { snap: PlayerSnapshot; hidden: boolean }) {
  const t = useT();
  const silent = snap.muted || snap.volume <= 0;
  const started = snap.status === "playing" || snap.status === "paused";
  if (!silent || !started || hidden) return null;
  return (
    <div
      dir="rtl"
      role="status"
      className="pointer-events-none absolute right-gutter top-6 z-30 flex items-center gap-2 rounded-full bg-canvas/85 px-3.5 py-2 text-field font-semibold text-ink"
    >
      <VolumeX size={20} strokeWidth={2.1} className="text-danger" />
      {t("Sound is muted")}
    </div>
  );
}
