import { ChevronRight } from "lucide-react";
import { useRowName } from "@/lib/row-names";
import { Kashida } from "./kashida";

/** The name of a row, in Arabic. With `onOpen` it opens everything in the row. */
export function RowTitle({ name, typed, onOpen }: { name: string; typed?: boolean; onOpen?: (name: string) => void }) {
  const shown = useRowName(name, typed);
  // The height stays while the name is on its way.
  const text = shown ? <bdi><Kashida>{shown}</Kashida></bdi> : "\u00a0";
  if (!onOpen) return text;
  return (
    <button
      type="button"
      onClick={() => onOpen(shown || name)}
      className="group/see inline-flex max-w-full items-center gap-1.5 text-start transition-opacity hover:opacity-80"
    >
      {text}
      <ChevronRight
        size={18}
        strokeWidth={2.4}
        className="dir-icon shrink-0 opacity-0 transition-opacity duration-200 group-hover/see:opacity-100 group-focus-visible/see:opacity-100"
      />
    </button>
  );
}
