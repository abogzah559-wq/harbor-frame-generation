import { useRef } from "react";
import { hasArabic } from "@/lib/arabic-meta";
import type { Meta } from "@/lib/cinemeta";
import { useGlideAbove } from "@/lib/use-glide-above";
import { useStory } from "@/lib/use-localized-overview";
import { wantsArabic } from "@/views/home/hero-mix";

/** The first lines of a title's story under its name in a banner. Where Arabic is
 *  wanted it is never shown in English: its room is kept until it comes, and
 *  stays as it is then, so that a short story does not pull the name down. */
export function BannerStory({ meta, lines = 3, className = "" }: { meta: Meta; lines?: 2 | 3; className?: string }) {
  const { story, pending } = useStory(meta);
  const glide = useGlideAbove();
  const shown = !wantsArabic() || hasArabic(story) ? story : undefined;
  const waited = useRef("");
  if (pending) waited.current = meta.id;
  const kept = waited.current === meta.id;
  if (!shown && !kept) return null;
  // None came: it closes, and the name glides down to the buttons.
  const none = !shown && !pending;
  return (
    <div ref={glide} className={`${none ? "" : "mt-4"} text-subtitle leading-[1.75] text-ink-muted ${className}`} style={kept && !none ? { minHeight: `${lines}lh` } : undefined}>
      {shown && <p className={`animate-fade-in ${lines === 2 ? "line-clamp-2" : "line-clamp-3"}`}>{shown}</p>}
    </div>
  );
}
