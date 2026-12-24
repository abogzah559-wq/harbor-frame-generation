/** Runs `most` of what it is given at the same time; the others wait for their turn. */
export function atMost(most: number): <T>(run: () => Promise<T>) => Promise<T> {
  let busy = 0;
  const waiting: Array<() => void> = [];
  return async (run) => {
    // A place that becomes free is handed on, so `busy` stays as it is then.
    if (busy >= most) await new Promise<void>((go) => waiting.push(go));
    else busy++;
    try {
      return await run();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else busy--;
    }
  };
}
