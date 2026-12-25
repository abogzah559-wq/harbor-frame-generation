import { useState, type ReactNode, type RefObject } from "react";
import { Picture } from "@/components/picture";
import { PosterBackdrop } from "@/components/poster-backdrop";
import { useSettings } from "@/lib/settings";

/** The banner of the front page, and of the pages that are set like it. */
export const FULL_BANNER = "h-[clamp(620px,88vh,1070px)]";
const FULL = { picture: FULL_BANNER, room: "min-h-[clamp(620px,88vh,1070px)]" };
/** 46 % of the window */
const LOW = { picture: "h-[max(340px,round(46vh,4px))]", room: "min-h-[max(340px,round(46vh,4px))]" };

/** The part of a picture in sight there, where the faces are. */
const PART = "object-[50%_22%]";

/**
 * The top of a page that has a picture of its own: as large as the banner of
 * the front page, with the same part of the picture in sight and the same fade
 * into the page, and the page's first row pulled up into it. A long story that
 * was opened makes it higher, below its picture.
 */
export function PageBanner({
  ref,
  owner,
  sources,
  preview,
  poster,
  low = false,
  corner,
  children,
}: {
  ref?: RefObject<HTMLElement | null>;
  owner: string;
  /** best first */
  sources: Array<string | null | undefined>;
  /** a small copy of it that is here already: the one on its card */
  preview?: string | null;
  /** stands in, out of focus, where none of them can be had */
  poster?: string;
  /** a list without a picture of its own */
  low?: boolean;
  /** at the top, on the side the page is read from */
  corner?: ReactNode;
  children: ReactNode;
}) {
  const { settings } = useSettings();
  const wide = sources.filter((s): s is string => !!s);
  const [failed, setFailed] = useState<string | null>(null);
  const none = wide.length === 0 || failed === wide[0];
  const size = low ? LOW : FULL;
  return (
    <section ref={ref} data-page-banner className={`relative flex w-full shrink-0 flex-col justify-end ${size.room}`}>
      <div className={`harbor-banner-melts absolute inset-x-0 top-0 overflow-hidden ${size.picture}`}>
        <div aria-hidden className="absolute inset-0 bg-gradient-to-br from-white/[0.06] via-transparent to-transparent" />
        <div className="settle-in absolute inset-0">
          {none && poster && <PosterBackdrop owner={owner} poster={poster} />}
          {wide.length > 0 && (
            <Picture
              owner={wide[0]}
              sources={wide}
              onFail={() => setFailed(wide[0])}
              className={PART}
              behind={preview && preview !== wide[0] && <Picture owner={preview} sources={[preview]} entrance="off" className={PART} />}
            />
          )}
        </div>
        <div aria-hidden className="harbor-scrim-side absolute inset-0" style={{ opacity: settings.heroShadow / 100 }} />
        <div aria-hidden className="harbor-scrim-bottom absolute inset-x-0 bottom-0 h-[62%]" />
      </div>
      {corner}
      <div className={`relative px-gutter pt-28 ${low ? "pb-6" : "pb-[clamp(72px,10vh,120px)]"}`}>
        <div className="rise-in flex max-w-[var(--banner-text)] flex-col items-start">{children}</div>
      </div>
    </section>
  );
}

/** What comes under it. */
export const UNDER_BANNER = "relative -mt-10";
