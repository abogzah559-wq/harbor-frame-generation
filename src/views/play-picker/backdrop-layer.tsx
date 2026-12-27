import { Picture } from "@/components/picture";
import { SoftPicture } from "@/components/soft-picture";
import { useTitleArt } from "@/lib/anime-art";
import type { Meta } from "@/lib/cinemeta";
import { bannerSize, tileSized, tmdbSized, windowPixels } from "@/lib/image-cache/tmdb-size";
import { useSettings } from "@/lib/settings";

/** The colours of what is about to be played, behind the page. Only a title's
 *  backdrop is ever drawn sharp, where the user has turned the blur off. */
export function BackdropLayer({ meta, still }: { meta: Meta; still?: string }) {
  const { settings } = useSettings();
  const { backdrop, part, card } = useTitleArt(meta);
  const sharp = !settings.streamBackdropBlur && !!backdrop;
  const sources = sharp
    ? [tmdbSized(backdrop, bannerSize(windowPixels(), true))]
    : [still, backdrop ? tileSized(backdrop) : part?.url, card];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 scale-105 opacity-50">
        {sharp ? <Picture owner={meta.id} sources={sources} /> : <SoftPicture owner={meta.id} sources={sources} blur={40} zoom={1.05} />}
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-canvas/30 via-canvas/85 to-canvas" />
      <div className="absolute inset-0 bg-gradient-to-r from-canvas/55 via-transparent to-canvas/55" />
    </div>
  );
}
