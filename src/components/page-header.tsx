import type { ReactNode } from "react";

/** The head of a page: every page's title starts at the same height and has the
 *  same size. `before` stands before the title, `end` on the other side. */
export function PageHeader({
  title,
  text,
  before,
  end,
}: {
  title: ReactNode;
  text?: ReactNode;
  before?: ReactNode;
  end?: ReactNode;
}) {
  return (
    <header className="relative flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
      <div className="flex min-w-0 items-center gap-4">
        {before}
        <div className="min-w-0">
          <h1 className="page-title text-ink">{title}</h1>
          {text && <p className="mt-2.5 max-w-[80ch] text-pretty text-field text-ink-muted">{text}</p>}
        </div>
      </div>
      {end && <div className="flex shrink-0 flex-wrap items-center gap-2">{end}</div>}
    </header>
  );
}
