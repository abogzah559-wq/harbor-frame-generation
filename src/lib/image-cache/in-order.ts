/**
 * Opens the first of `count` addresses that works, the best one first. Where one
 * is already `here`, it goes up at once and only the better ones before it are
 * tried after that (none when `steady`). When it turns out to be damaged, the
 * others are tried as if it had never been here. False: none of them worked.
 */
export async function openInOrder(
  count: number,
  here: number,
  steady: boolean,
  open: (i: number) => Promise<boolean>,
): Promise<boolean> {
  const drawn = here > 0 && (await open(here));
  if (drawn && steady) return true;
  for (let i = 0; i < count; i++) {
    if (here > 0 && i === here) {
      if (drawn) return true;
    } else if (await open(i)) return true;
  }
  return false;
}
