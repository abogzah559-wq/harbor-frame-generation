import { Row } from "@/components/row";

/** A row that is still loading: the same row with empty cards, so nothing moves when they fill. */
export function RowSkeleton() {
  return (
    <Row title={<span className="block h-7 w-44 rounded-md bg-elevated/50" />}>
      {Array.from({ length: 12 }, (_, i) => (
        <div key={i} className="flex flex-col gap-2.5">
          <div className="aspect-[2/3] rounded-xl bg-elevated/50" />
          <div className="h-3.5 w-3/5 rounded bg-elevated/40" />
        </div>
      ))}
    </Row>
  );
}
