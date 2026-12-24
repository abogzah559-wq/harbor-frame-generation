type Round<K, V> = { keys: Set<K>; answers: Promise<Map<K, V>> };

/** How long a question waits for others to go with it. */
const GATHER_MS = 40;

/**
 * Many cards ask for the same kind of thing at nearly the same moment: their
 * questions go out as one, `most` at a time. Rejects when that one fails.
 */
export function gathered<K, V>(ask: (keys: K[]) => Promise<Map<K, V>>, most: number): (key: K) => Promise<V | undefined> {
  let open: Round<K, V> | null = null;
  const start = (): Round<K, V> => {
    const keys = new Set<K>();
    const answers = new Promise((go) => setTimeout(go, GATHER_MS)).then(() => {
      if (open?.keys === keys) open = null;
      return ask([...keys]);
    });
    return { keys, answers };
  };
  return async (key) => {
    if (!open || open.keys.size >= most) open = start();
    open.keys.add(key);
    return (await open.answers).get(key);
  };
}
