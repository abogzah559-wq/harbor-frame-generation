/** Asked again whenever there is a free place: what is on the screen comes first
 *  even when it was asked for last, and what nobody waits for any more leaves. */
export type Rank = () => number;
/** On the screen, or as important. */
export const NOW = 0;
/** On the screen as well, after the first look of everything there: the banner, the
 *  sharp picture where a small one stands in for it, and the same for the banner,
 *  whose bytes are those of ten covers. */
export const NEXT = 0.3;
export const SHARP = 0.6;
export const WIDE = 0.8;
/** Close to it. */
export const SOON = 1;
/** For the next start, or the next page. */
export const LATER = 2;
export const NEVER = Infinity;

export class NotWanted extends Error {}

/** Where jobs wait: `most` of them run at a time, and the last `kept` places are
 *  only given to those that are wanted now. While `cuts`, nothing shares the line with
 *  the first look of what is on the screen, and what nothing on the screen needs is
 *  stopped on its way for something that is on it. */
export type Line = {
  run: <T>(job: (stop: AbortSignal) => Promise<T>, rank: Rank) => Promise<T>;
  /** Something may have become more important than it was, or less. */
  look: () => void;
  /** Resolves when nothing that comes before `rank` waits or runs. */
  quiet: (rank: number) => Promise<void>;
};

export function line(most: number, kept = 0, cuts: () => boolean = () => false): Line {
  type Waiting = { rank: Rank; go: () => void; leave: (why: Error) => void };
  let waiting: Waiting[] = [];
  const running = new Set<{ rank: Rank; stop: AbortController }>();
  let listeners: Array<{ rank: number; tell: () => void }> = [];

  const settle = () => {
    if (listeners.length === 0) return;
    const first = Math.min(NEVER, ...[...waiting, ...running].map((job) => job.rank()));
    const told = listeners.filter((l) => first >= l.rank);
    listeners = listeners.filter((l) => first < l.rank);
    told.forEach((l) => l.tell());
  };
  const look = () => {
    if (waiting.length === 0) return settle();
    const ranked = waiting.map((job) => ({ job, rank: job.rank() }));
    const gone = ranked.filter((r) => r.rank === NEVER);
    // First come, first served among equals: sorting keeps their order.
    const next = ranked.filter((r) => r.rank !== NEVER).sort((a, b) => a.rank - b.rank);
    // Its place is free when it has stopped, and somebody else looks then.
    if (next[0]?.rank < SOON && cuts()) for (const job of running) if (job.rank() >= LATER) job.stop.abort(new NotWanted("not wanted now"));
    const taken = new Set<Waiting>();
    let free = most - running.size;
    for (const { job, rank } of next) {
      if (free <= (rank > NOW ? kept : 0)) break;
      if (rank > NOW && cuts() && [...running].some((other) => other.rank() < (rank < LATER ? NEXT : SOON))) break;
      free--;
      taken.add(job);
    }
    waiting = waiting.filter((job) => !taken.has(job) && !gone.some((g) => g.job === job));
    gone.forEach(({ job }) => job.leave(new NotWanted("not wanted any more")));
    taken.forEach((job) => job.go());
    settle();
  };
  return {
    look,
    quiet: (rank) =>
      new Promise((tell) => {
        listeners.push({ rank, tell });
        settle();
      }),
    run: async (job, rank) => {
      const it = { rank, stop: new AbortController() };
      await new Promise<void>((go, leave) => {
        const start = () => {
          running.add(it);
          go();
        };
        waiting.push({ rank, go: start, leave });
        look();
      });
      try {
        return await job(it.stop.signal);
      } finally {
        running.delete(it);
        look();
      }
    },
  };
}
