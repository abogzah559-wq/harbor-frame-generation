/** Runs at most `most` jobs at a time. The urgent ones go before the others. */
export function takeTurns(most: number): <T>(job: () => Promise<T>, urgent: boolean) => Promise<T> {
  const first: Array<() => void> = [];
  const later: Array<() => void> = [];
  let running = 0;
  return async (job, urgent) => {
    if (running < most) running++;
    else await new Promise<void>((go) => (urgent ? first : later).push(go));
    try {
      return await job();
    } finally {
      const next = first.shift() ?? later.shift();
      // The place is handed on, so nothing that comes meanwhile can take it.
      if (next) next();
      else running--;
    }
  };
}
