type Round<K, V> = { keys: Set<K>; answers: Promise<Map<K, V>> };

/**
 * Many cards ask for the same kind of thing at nearly the same moment: their
 * questions go out as one, `most` at a time, after waiting `ms` for others.
 * Rejects when that one fails.
 */
export function gathered<K, V>(ask: (keys: K[]) => Promise<Map<K, V>>, most: number, ms = 40): (key: K) => Promise<V | undefined> {
  let open: Round<K, V> | null = null;
  const start = (): Round<K, V> => {
    const keys = new Set<K>();
    const answers = new Promise((go) => setTimeout(go, ms)).then(() => {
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
