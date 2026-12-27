type Job = { run: () => void };

/**
 * A queue that does a few jobs per frame (`some`: how many just now), in the order they came. For work that
 * many cards want at the same moment (a row comes near the screen): done in one
 * go it would hold the page up.
 *
 * The first jobs run at once. Returns a way to take the job back.
 */
export function turns(some: number | (() => number)): (run: () => void) => () => void {
  const quota = () => (typeof some === "number" ? some : some());
  const waiting: Job[] = [];
  let perFrame = quota();
  let left = perFrame;
  let ticking = false;
  const frame = () => {
    left = perFrame = quota();
    while (left > 0 && waiting.length > 0) {
      left--;
      const { run } = waiting.shift()!;
      try {
        run();
      } catch (e) {
        // Reported like any other error; the jobs after it still get their turn.
        reportError(e);
      }
    }
    // One more frame than there is work, so that the quota is full again after it.
    ticking = left < perFrame;
    if (ticking) requestAnimationFrame(frame);
  };
  return (run) => {
    const job = { run };
    if (left > 0 && waiting.length === 0) {
      left--;
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(frame);
      }
      run();
      return () => {};
    }
    waiting.push(job);
    return () => {
      const at = waiting.indexOf(job);
      if (at >= 0) waiting.splice(at, 1);
    };
  };
}
