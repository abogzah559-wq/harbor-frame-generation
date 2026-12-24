import { Cell, CELL_BAR_PX } from "./cell";
import { layoutSlotCount, type Layout, type SlotChannel } from "@/lib/multiview/store";

/** Columns and rows. */
const SHAPE: Record<Layout, [number, number]> = { "1": [1, 1], "2": [2, 1], "3": [3, 1], "2x2": [2, 2] };
const GAP = 16;

/** The widest cell that leaves a 16:9 picture under its bar and still fits the page. */
function cellWidth([columns, rows]: [number, number]): string {
  const share = (all: string, n: number) => `(${all} - ${(n - 1) * GAP}px) / ${n}`;
  return `min(${share("100cqw", columns)}, (${share("100cqh", rows)} - ${CELL_BAR_PX}px) * 16 / 9)`;
}

export function Grid({
  layout,
  slots,
  focusIndex,
  onPick,
  onClose,
  onFocus,
  onMute,
}: {
  layout: Layout;
  slots: (SlotChannel | null)[];
  focusIndex: number;
  onPick: (slot: number) => void;
  onClose: (slot: number) => void;
  onFocus: (slot: number) => void;
  onMute: () => void;
}) {
  const count = layoutSlotCount(layout);
  const width = cellWidth(SHAPE[layout]);
  return (
    <div className="h-full w-full [container-type:size]">
      <div
        className="grid h-full content-center justify-center"
        style={{
          gap: GAP,
          gridTemplateColumns: `repeat(${SHAPE[layout][0]}, ${width})`,
          gridAutoRows: `calc(${width} * 9 / 16 + ${CELL_BAR_PX}px)`,
        }}
      >
        {Array.from({ length: count }, (_, i) => (
          <Cell
            key={i}
            slot={i}
            channel={slots[i] ?? null}
            focused={focusIndex === i}
            onPick={() => onPick(i)}
            onClose={() => onClose(i)}
            onFocus={() => onFocus(i)}
            onMute={onMute}
          />
        ))}
      </div>
    </div>
  );
}
