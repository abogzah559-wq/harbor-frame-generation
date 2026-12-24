import { createContext, useContext, useEffect } from "react";

export const MAX_PAGES = 30;
export const MIN_INITIAL_FILL = 12;
export const SPOTLIGHT_TIMEOUT_MS = 12000;
export const SPOTLIGHT_SELF_TIMEOUT_MS = 9000;

export type SpotlightGate = {
  ready: boolean;
  markDone: () => void;
};

/** Every row of the page tells how many titles it found, so that the page knows when none did. */
export const RowCountContext = createContext<(row: string, titles: number) => void>(() => {});

export function useTellCount(row: string, items: readonly unknown[] | null): void {
  const tell = useContext(RowCountContext);
  const titles = items?.length;
  useEffect(() => {
    if (titles != null) tell(row, titles);
  }, [tell, row, titles]);
}

export const SpotlightGateContext = createContext<SpotlightGate>({
  ready: true,
  markDone: () => {},
});
