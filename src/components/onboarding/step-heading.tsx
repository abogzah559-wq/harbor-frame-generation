import type { ReactNode } from "react";
import { Kashida } from "@/components/kashida";

/** What every step opens with: its subject, its question and why it asks. */
export function StepHeading({ about, title, mark, children }: { about?: string; title: string; mark?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col">
      {about && <span className="text-field font-medium text-ink-muted">{about}</span>}
      <h1 className="flex flex-wrap items-center gap-x-4 font-display text-[clamp(36px,3.4vw,68px)] font-bold leading-[1.45] text-ink">
        <Kashida>{title}</Kashida>
        {mark}
      </h1>
      {children && <p className="mt-2 max-w-[62ch] text-subtitle leading-[1.75] text-ink-muted">{children}</p>}
    </div>
  );
}
