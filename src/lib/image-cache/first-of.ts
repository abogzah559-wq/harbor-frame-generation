type Way<T> = (signal: AbortSignal) => Promise<T>;

/** Tries the ways in order. The next one starts as soon as the one before fails,
 *  or has been silent for `hedgeMs`; the first answer wins and stops the rest. */
export function firstOf<T>(ways: Way<T>[], hedgeMs: number, giveUpMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = new AbortController();
    let next = 0;
    let running = 0;
    let hedge: ReturnType<typeof setTimeout> | undefined;
    let settled = false;
    const finish = (act: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(hedge);
      clearTimeout(limit);
      act();
      stop.abort();
    };
    const limit = setTimeout(() => finish(() => reject(new Error("no answer"))), giveUpMs);
    const start = () => {
      clearTimeout(hedge);
      const way = ways[next++];
      if (!way) return;
      running++;
      if (next < ways.length) hedge = setTimeout(start, hedgeMs);
      way(stop.signal).then(
        (value) => finish(() => resolve(value)),
        (error) => {
          running--;
          if (settled) return;
          if (next < ways.length) start();
          else if (running === 0) finish(() => reject(error));
        },
      );
    };
    start();
  });
}
