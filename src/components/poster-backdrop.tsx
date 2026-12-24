import { Picture } from "./picture";
import { posterPlate } from "./poster";

/** Stands where a title has no wide picture that would be sharp there: its poster
 *  out of focus, so that only the colours are left, darker towards the page. */
export function PosterBackdrop({ owner, poster, className = "absolute inset-0" }: { owner: string; poster?: string; className?: string }) {
  return (
    <div aria-hidden className={`${className} overflow-hidden`}>
      <Picture
        owner={owner}
        sources={[poster]}
        className="scale-125 blur-[60px] saturate-[1.3]"
        behind={<span className="absolute inset-0" style={{ background: posterPlate(owner) }} />}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-canvas/10 via-canvas/25 to-canvas/80" />
    </div>
  );
}
