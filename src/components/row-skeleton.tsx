import type { ReactNode } from "react";
import { Row } from "@/components/row";

/** A row that is still loading: the same row with empty cards, so nothing moves when they fill. */
export function RowSkeleton({
  title = <span className="harbor-loading block h-7 w-44 rounded-md" />,
  min,
}: {
  /** null for a row that has its title above it */
  title?: ReactNode;
  min?: number;
}) {
  return (
    <Row title={title} min={min}>
      {Array.from({ length: 12 }, (_, i) => (
        <div key={i} className="flex flex-col gap-3">
          <div className="harbor-loading aspect-[2/3] rounded-[var(--poster-radius,12px)]" />
          {/* as high as the name of a card */}
          <div className="-mb-4 h-[2.9em] text-field">
            <div className="harbor-loading mt-1 h-3.5 w-3/5 rounded-full" />
          </div>
        </div>
      ))}
    </Row>
  );
}
