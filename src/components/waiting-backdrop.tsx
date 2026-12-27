import { SoftPicture } from "@/components/soft-picture";
import { useTitleArt } from "@/lib/anime-art";
import type { Meta } from "@/lib/cinemeta";
import { tileSized } from "@/lib/image-cache/tmdb-size";
import { useActiveKid } from "@/lib/profiles";

/** Where the bubbles of a child's profile rise, in percent from the left. */
const BUBBLES = [8, 20, 33, 47, 60, 72, 85, 94];

/** Behind the screens between a press on play and the first picture of the video:
 *  the title's colours, or for a child the sea. */
export function WaitingBackdrop({ meta, still }: { meta: Meta; still?: string }) {
  const kid = useActiveKid();
  const { backdrop: whole, part, card } = useTitleArt(meta);
  const backdrop = whole ?? part?.url;
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden ${kid ? "bg-[#0c4a6e]" : "bg-black"}`}>
      <div className={`absolute inset-0 ${kid ? "opacity-20" : "opacity-40"}`}>
        <SoftPicture owner={meta.id} sources={[still, backdrop && tileSized(backdrop), card]} blur={kid ? 36 : 28} zoom={1.08} saturate={1.5} />
      </div>
      <div
        className={`absolute inset-0 ${
          kid
            ? "bg-gradient-to-b from-[#3aa6c4]/85 via-[#1c789f]/88 to-[#0a3d5c]/94"
            : "bg-gradient-to-b from-black/65 via-black/55 to-black/85"
        }`}
      />
      {kid && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {BUBBLES.map((left, i) => (
            <span
              key={i}
              className="curfew-bubble absolute bottom-0 rounded-full bg-white/25"
              style={{
                left: `${left}%`,
                width: 12 + (i % 3) * 6,
                height: 12 + (i % 3) * 6,
                animationDelay: `-${(1 + ((i * 1.7) % 6)).toFixed(1)}s`,
                animationDuration: `${6 + (i % 4)}s`,
              }}
            />
          ))}
          <div className="curfew-bob absolute bottom-[14%] left-[10%]">
            <img
              src="/kids/doodles/liloctored.png"
              alt=""
              draggable={false}
              className="h-24 w-auto opacity-85"
            />
          </div>
          <img
            src="/kids/doodles/lilpurpocto.png"
            alt=""
            draggable={false}
            className="absolute bottom-[12%] right-[12%] h-20 w-auto opacity-75"
          />
          <img
            src="/kids/doodles/lilorangestar2.png"
            alt=""
            draggable={false}
            className="absolute right-[18%] top-[18%] h-10 w-auto opacity-90"
          />
        </div>
      )}
    </div>
  );
}
