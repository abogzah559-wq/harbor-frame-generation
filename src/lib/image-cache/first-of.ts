/** `alive` is called with every sign of an answer. */
type Way<T> = (signal: AbortSignal, alive: () => void) => Promise<T>;

/** Tries the ways in order. The next one starts as soon as the one before fails,
 *  or has been silent for `silentMs`; the first whole answer wins and stops the
 *  rest. On a slow line an answer that is on its way is not asked for again: that
 *  would only make both slower. Gives up after `giveUpMs` without a sign, and as soon as it
 *  is `stopped`. */
export function firstOf<T>(ways: Way<T>[], silentMs: number, giveUpMs: number, stopped?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = new AbortController();
    let next = 0;
    let running = 0;
    let hedge: ReturnType<typeof setTimeout> | undefined;
    let limit: ReturnType<typeof setTimeout> | undefined;
    let settled = false;
    const finish = (act: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(hedge);
      clearTimeout(limit);
      stopped?.removeEventListener("abort", cut);
      act();
      stop.abort();
    };
    const cut = () => finish(() => reject(stopped?.reason));
    stopped?.addEventListener("abort", cut, { once: true });
    const wait = () => {
      if (settled) return;
      clearTimeout(hedge);
      clearTimeout(limit);
      if (next < ways.length) hedge = setTimeout(start, silentMs);
      limit = setTimeout(() => finish(() => reject(new Error("no answer"))), giveUpMs);
    };
    const start = () => {
      const way = ways[next++];
      if (!way) return;
      running++;
      wait();
      way(stop.signal, wait).then(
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
