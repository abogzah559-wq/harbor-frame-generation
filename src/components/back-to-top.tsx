import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { useT } from "@/lib/i18n";

/** Fits in the page's margin, beside the posters and not over them. */
const SIZE = "clamp(28px, var(--spacing-gutter) - 18px, 44px)";

export function BackToTop({
  scrollRef,
  threshold = 600,
}: {
  scrollRef: React.RefObject<HTMLElement | null>;
  threshold?: number;
}) {
  const t = useT();
  const [show, setShow] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => setShow(el.scrollTop > threshold);
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [scrollRef, threshold]);

  return (
    <button
      onClick={() => scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label={t("Back to top")}
      tabIndex={show ? 0 : -1}
      aria-hidden={!show}
      style={{ width: SIZE, height: SIZE, insetInlineEnd: `max(2px, calc((var(--spacing-gutter) - ${SIZE}) / 2))` }}
      className={`fixed bottom-6 z-40 flex items-center justify-center rounded-full border border-edge bg-elevated text-ink shadow-[0_10px_28px_-10px_rgba(0,0,0,0.8)] transition-[transform,opacity,background-color] duration-300 hover:bg-raised ${
        show
          ? "translate-y-0 opacity-100"
          : "pointer-events-none translate-y-2 opacity-0"
      }`}
    >
      <ArrowUp strokeWidth={2} className="h-[46%] w-[46%]" />
    </button>
  );
}
