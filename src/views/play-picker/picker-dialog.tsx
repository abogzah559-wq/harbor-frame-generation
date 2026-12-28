import { useEffect, useId, useRef, type ReactNode } from "react";
import { WaitingBackdrop } from "@/components/waiting-backdrop";
import type { Meta } from "@/lib/cinemeta";
import { useEscape } from "@/lib/use-escape";
import type { PlayEpisode } from "@/lib/view";

/** What stands in the way of playing, on the title's own colours like the screens
 *  before and after it. Escape does what the last button does. */
export function PickerDialog({
  meta,
  episode,
  title,
  text,
  points,
  onClose,
  actions,
  children,
}: {
  meta: Meta;
  episode?: PlayEpisode;
  title: string;
  text: string;
  points?: string[];
  onClose: () => void;
  actions: ReactNode;
  children?: ReactNode;
}) {
  const page = useRef<HTMLElement>(null);
  const [heading, words] = [useId(), useId()];
  useEscape(true, onClose, page);
  // The keyboard goes on inside it, not in the page behind it.
  useEffect(() => page.current?.focus({ preventScroll: true }), []);
  return (
    <main ref={page} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={heading} aria-describedby={words} className="fixed inset-0 z-[120] overflow-hidden outline-none">
      <WaitingBackdrop meta={meta} still={episode?.still} />
      <div data-tauri-drag-region className="absolute inset-x-0 top-0 z-20 h-16" />
      <div className="absolute inset-0 overflow-y-auto">
        <div className="mx-auto flex min-h-full max-w-5xl flex-col items-center justify-center gap-5 px-8 py-20 text-center [&>:not(h1)]:max-w-2xl">
          <h1 id={heading} className="page-title text-balance text-ink">
            {title}
          </h1>
          <p id={words} className="text-field leading-relaxed text-white/75">
            {text}
          </p>
          {points && (
            <ul className="list-disc space-y-1.5 ps-5 text-start text-label leading-relaxed text-white/75 marker:text-white/40">
              {points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          )}
          {children}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">{actions}</div>
        </div>
      </div>
    </main>
  );
}
