/**
 * The services behind the lists answer with an empty list when they could not
 * be reached: most of who asks has nothing better to do with it. Who needs to
 * know whether a list is over or only did not come compares this number before
 * and after.
 */
let times = 0;

export const noteUnanswered = (): void => void times++;
export const unanswered = (): number => times;
