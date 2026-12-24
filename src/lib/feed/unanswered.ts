/**
 * The services behind the lists answer with an empty list when they could not
 * be reached: most of who asks has nothing better to do with it. Who needs to
 * know whether a list is over or only did not come compares this number before
 * and after.
 */
let times = 0;

export const noteUnanswered = (): void => void times++;
export const unanswered = (): number => times;

/** What `ask` gave, and whether a service could not be reached meanwhile. */
export async function heard<T>(ask: () => Promise<T>): Promise<{ got: T | null; lost: boolean }> {
  const before = times;
  const got = await ask().catch(() => {
    times++;
    return null;
  });
  return { got, lost: times !== before };
}
