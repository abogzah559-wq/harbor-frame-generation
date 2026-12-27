import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Kashida, kashidaIn } from "@/components/kashida";
import { useArabicLogo } from "@/lib/arabic-logo";
import { hasArabic, useArabicMeta } from "@/lib/arabic-meta";
import type { Meta } from "@/lib/cinemeta";
import { onLetters } from "@/lib/fit-text";
import { usePicture } from "@/lib/image-cache/use-picture";
import { linesOf, partsOf, subSize, type Line, type Parts } from "@/lib/title-lines";
import { useElapsed } from "@/lib/use-elapsed";

/** What a plate shows is known at once, except the first time a title is seen:
 *  then it waits this long for the Arabic name or logo. */
const WAIT_MS = 700;

/** `box` is as high as one line of `text`: nothing moves when the name comes. */
const SIZES = {
  /** across a whole page */
  page: {
    box: "min-h-[clamp(64px,7.25vw,151px)]",
    text: "text-[clamp(44px,5vw,104px)] leading-[1.45]",
    logo: "max-h-[clamp(110px,10vw,190px)] max-w-[min(560px,46vw)]",
  },
  /** inside a card */
  card: {
    box: "min-h-[clamp(68px,4.76vw,101px)]",
    text: "text-[clamp(34px,3.4vw,72px)] leading-[1.4]",
    logo: "max-h-[88px] max-w-[min(360px,58%)]",
  },
  /** on a small picture */
  tile: {
    box: "",
    text: "text-center text-subtitle leading-[1.35]",
    logo: "mx-auto max-h-11 max-w-[86%]",
  },
};

/** Smaller than this the second part of a name could not be read from a sofa. */
const LEAST_SUB_PX = 15;

type Set = { lines: Line[]; sub: number };

/** How a name is set in the room it has. A copy of it is measured, at its full
 *  size and in the letters it will have. */
function settle(plate: HTMLElement, box: HTMLElement, { main, sub }: Parts): Set | null {
  const room = box.clientWidth;
  if (!room) return null;
  const copy = plate.cloneNode(false) as HTMLElement;
  copy.style.cssText = "position:absolute;visibility:hidden;width:max-content;max-width:none;white-space:nowrap;animation:none";
  const words = main.split(/\s+/);
  const piece = (text: string, drawn = false) => {
    const el = document.createElement("span");
    el.className = "title-long inline-block";
    const at = drawn ? kashidaIn(text) : null;
    if (at) {
      const i = document.createElement("i");
      i.dataset.kashida = at.tatweel;
      el.append(text.slice(0, at.at), i, text.slice(at.at));
    } else el.append(text);
    copy.append(el, " ");
    return el;
  };
  const [whole, ...rest] = [piece(main, true), piece("\u00a0"), ...words.map((w) => piece(w)), ...(sub ? [piece(sub)] : [])];
  box.append(copy);
  const px = parseFloat(getComputedStyle(copy).fontSize);
  // Not their rectangles: a card may be drawn larger or smaller than it is.
  const wide = whole.offsetWidth;
  const [space, ...widths] = rest.map((el) => el.offsetWidth);
  copy.remove();
  if (!wide) return null;
  const subWide = sub ? widths.pop()! : 0;
  const lines = linesOf(words, widths, space, wide, room);
  const above = lines.length > 1 ? Math.max(...lines.map((l) => l.size * (sumOf(l.text, words, widths, space)))) : wide * lines[0].size;
  return { lines, sub: sub ? subSize(subWide, above, room, LEAST_SUB_PX / px) : 0 };
}

function sumOf(text: string, words: string[], widths: number[], space: number): number {
  const count = text.split(" ").length;
  const from = text === words.slice(0, count).join(" ") ? 0 : words.length - count;
  return widths.slice(from, from + count).reduce((a, b) => a + b, 0) + space * (count - 1);
}

/** A name in the letters of a plate, whole, however long it is. */
export function PlateName({
  as: Tag = "h1",
  size = "page",
  white = false,
  children,
}: {
  as?: "h1" | "h2" | "h3";
  size?: keyof typeof SIZES;
  /** on a picture that is dark in every theme */
  white?: boolean;
  children: string;
}) {
  const parts = useMemo(() => partsOf(children), [children]);
  const box = useRef<HTMLDivElement>(null);
  const plate = useRef<HTMLHeadingElement>(null);
  const [set, setSet] = useState<Set | null>(null);
  useLayoutEffect(() => {
    const again = () => {
      const next = settle(plate.current!, box.current!, parts);
      if (next) setSet((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
    };
    again();
    const resized = new ResizeObserver(again);
    resized.observe(box.current!);
    const off = onLetters(again);
    return () => {
      resized.disconnect();
      off();
    };
  }, [parts, size]);
  const lines = set?.lines ?? [{ text: parts.main, size: 1 }];
  return (
    <div ref={box} className="w-full min-w-0">
      <Tag
        ref={plate}
        dir="auto"
        data-no-translate
        data-lines={lines.length}
        className={`title-plate picture-fade font-display font-bold ${white ? "text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]" : "text-ink"} ${SIZES[size].text}`}
      >
        {lines.map((l, i) => (
          <span key={i} className="block whitespace-nowrap" style={{ fontSize: l.size < 1 ? `${l.size}em` : undefined }}>
            {i > 0 && <span className="sr-only"> </span>}
            {lines.length === 1 ? <Kashida>{l.text}</Kashida> : <span className="title-long">{l.text}</span>}
          </span>
        ))}
        {parts.sub && (
          <span className={`title-plate-sub block text-balance ${white ? "text-white/85" : "text-ink/80"}`} style={{ fontSize: `${set?.sub || 0.42}em` }}>
            <span className="sr-only">{parts.sep}</span>
            {parts.sub}
          </span>
        )}
      </Tag>
    </div>
  );
}

/** "(2026)" at the end tells two titles apart in a list. Where one is shown large
 *  its year is written under it. */
const withoutYear = (name: string) => name.replace(/(\S)\s*\((?:19|20)\d\d\)$/, "$1");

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
  active = true,
  white,
  className = "",
}: {
  meta: Meta;
  /** when the page knows the name better than the meta does */
  name?: string;
  size?: keyof typeof SIZES;
  as?: "h1" | "h2" | "h3";
  /** in sight; a slide that waits beside the banner is not */
  active?: boolean;
  white?: boolean;
  className?: string;
}) {
  const own = useArabicMeta(meta).name;
  const name = withoutYear(given && hasArabic(given) ? given : hasArabic(own) ? own : given || own);
  const logo = useArabicLogo(meta);
  const [failed, setFailed] = useState(false);
  const { shown, onBroken } = usePicture([logo], { owner: logo ?? "", urgent: "first", onFail: () => setFailed(true) });
  const known = logo === null || failed ? hasArabic(name) : !!shown;
  // A slide that waits beside the banner has done its waiting when it comes.
  const late = useElapsed(!known, WAIT_MS);
  const [written, setWritten] = useState(false);
  const asText = written || late || (known && !shown);
  useEffect(() => {
    if (!active) setWritten(false);
    else if (asText) setWritten(true);
  }, [active, asText]);
  const s = SIZES[size];
  return (
    <div className={`relative flex w-full items-end ${s.box} ${className}`}>
      {asText ? (
        <PlateName as={as} size={size} white={white}>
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
