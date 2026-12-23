import { useCallback, useState } from "react";

/**
 * What a service answered for one account. For any other account, and before the
 * first answer, `value` is `empty` (a constant) and `known` is false, so nothing
 * of one profile can be shown, or saved, as another's.
 */
export function useOwned<T>(owner: string | null, empty: T): { value: T; known: boolean; set: (value: T) => void } {
  const [got, setGot] = useState<{ owner: string; value: T } | null>(null);
  const mine = got && got.owner === owner ? got : null;
  const set = useCallback(
    (value: T) => {
      if (owner != null) setGot({ owner, value });
    },
    [owner],
  );
  return { value: mine ? mine.value : empty, known: !!mine, set };
}
