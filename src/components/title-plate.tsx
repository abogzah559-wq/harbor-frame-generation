import { useEffect, useState } from "react";
import { FitText } from "@/components/fit-text";
import { Kashida } from "@/components/kashida";
import { useArabicLogo } from "@/lib/arabic-logo";
import { hasArabic, useArabicMeta } from "@/lib/arabic-meta";
import type { Meta } from "@/lib/cinemeta";
import { usePicture } from "@/lib/image-cache/use-picture";

/** What a plate shows is known at once, except the first time a title is seen:
 *  then it waits this long for the Arabic name or logo. */
const WAIT_MS = 700;

const SIZES = {
  /** across a whole page */
  page: {
    box: "min-h-[clamp(58px,6.5vw,135px)]",
    text: "text-[clamp(44px,5vw,104px)] leading-[1.45]",
    logo: "max-h-[clamp(110px,10vw,190px)] max-w-[min(560px,46vw)]",
  },
  /** inside a card */
  card: {
    box: "min-h-[68px]",
    text: "text-[clamp(34px,3.4vw,72px)] leading-[1.4]",
    logo: "max-h-[88px] max-w-[min(360px,58%)]",
  },
};

/** False until `ms` after `on` became true. */
function useElapsed(on: boolean, ms: number): boolean {
  const [elapsed, setElapsed] = useState(false);
  useEffect(() => {
    setElapsed(false);
    if (!on) return;
    const timer = window.setTimeout(() => setElapsed(true), ms);
    return () => window.clearTimeout(timer);
  }, [on, ms]);
  return elapsed;
}

/** A name in the letters of a plate, whole, however long it is. */
export function PlateName({
  as = "h1",
  lines = 3,
  size = "page",
  children,
}: {
  as?: "h1" | "h2" | "h3";
  lines?: 2 | 3;
  size?: keyof typeof SIZES;
  children: string;
}) {
  return (
    <FitText
      as={as}
      data-no-translate
      lines={lines}
      min={0.5}
      className={`title-room picture-fade w-full font-display font-bold text-ink ${SIZES[size].text}`}
    >
      <Kashida>{children}</Kashida>
    </FitText>
  );
}

/**
 * The name of a title where it is shown large: its Arabic logo when it has one,
 * its Arabic name otherwise. Once the name is written out it stays for as long
 * as the plate is in sight.
 */
export function TitlePlate({
  meta,
  name: given,
  size = "page",
  as = "h2",
  lines = 2,
  active = true,
  className = "",
}: {
  meta: Meta;
  /** when the page knows the name better than the meta does */
  name?: string;
  size?: keyof typeof SIZES;
  as?: "h1" | "h2" | "h3";
  lines?: 2 | 3;
  /** in sight; a slide that waits beside the banner is not */
  active?: boolean;
  className?: string;
}) {
  const own = useArabicMeta(meta).name;
  const name = given && hasArabic(given) ? given : hasArabic(own) ? own : given || own;
  const logo = useArabicLogo(meta);
  const [failed, setFailed] = useState(false);
  const { shown, onBroken } = usePicture([logo], { owner: logo ?? "", urgent: true, onFail: () => setFailed(true) });
  const known = logo === null || failed ? hasArabic(name) : !!shown;
  const late = useElapsed(active && !known, WAIT_MS);
  const [written, setWritten] = useState(false);
  const asText = written || late || (known && !shown);
  useEffect(() => {
    if (!active) setWritten(false);
    else if (asText) setWritten(true);
  }, [active, asText]);
  const s = SIZES[size];
  return (
    <div className={`relative flex items-end ${s.box} ${className}`}>
      {asText ? (
        <PlateName as={as} lines={lines} size={size}>
          {name}
        </PlateName>
      ) : (
        shown && (
          <img
            src={shown.src}
            alt={name}
            draggable={false}
            decoding="sync"
            onError={onBroken}
            className={`w-auto object-contain object-left rtl:object-right drop-shadow-[0_6px_22px_rgba(0,0,0,0.45)] ${s.logo} ${shown.instant ? "" : "picture-fade"}`}
          />
        )
      )}
    </div>
  );
}
