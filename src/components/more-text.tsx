import { ChevronDown } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useT } from "@/lib/i18n";

type Props = {
  text: string;
  /** what is there before it is opened */
  lines?: number;
  className?: string;
  /** the same text with links in it */
  children?: ReactNode;
};

/**
 * A story, a biography, a review: its first lines, and a button for the rest
 * where there is a rest. Its last line fades out, see the end of index.css.
 */
export function MoreText(props: Props) {
  // Another text starts closed.
  return <Story key={props.text} {...props} />;
}

/** The room of a story that is still on its way, closed. */
export function TextRoom({ lines = 3, className = "" }: Pick<Props, "lines" | "className">) {
  return (
    <div aria-hidden>
      <p className={className} style={{ height: `${lines}lh` }} />
      <span className="mt-1 inline-flex text-label">&nbsp;</span>
    </div>
  );
}

function Story({ text, lines = 3, className = "", children }: Props) {
  const t = useT();
  const id = useId();
  const box = useRef<HTMLParagraphElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);

  useLayoutEffect(() => {
    const el = box.current!;
    const check = () => {
      const line = parseFloat(getComputedStyle(el).lineHeight);
      setMore(el.scrollHeight > line * (lines + 0.5));
    };
    check();
    const sizes = new ResizeObserver(check);
    sizes.observe(el);
    return () => sizes.disconnect();
  }, [lines]);

  const close = () => {
    setOpen(false);
    // The end of a long text can be a screen below its beginning.
    requestAnimationFrame(() => button.current?.scrollIntoView({ block: "nearest" }));
  };

  return (
    <div className="max-w-3xl">
      <p
        ref={box}
        id={id}
        dir="auto"
        // The keyboard reached a link in the hidden part.
        onScroll={open ? undefined : () => setOpen(true)}
        className={`whitespace-pre-line [text-align:match-parent] ${open ? "" : "line-clamp-[var(--lines)]"} ${className}`}
        style={{ "--lines": lines } as CSSProperties}
      >
        {children ?? text.replace(/\s*\n\s*/g, "\n")}
      </p>
      {more && (
        <button
          ref={button}
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={open ? close : () => setOpen(true)}
          className="mt-1 inline-flex items-center gap-1 text-label font-medium text-ink-muted transition-colors hover:text-ink"
        >
          {open ? t("Show less") : t("Show more")}
          <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
        </button>
      )}
    </div>
  );
}
