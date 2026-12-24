import { useCallback, useEffect, useRef, useState } from "react";

/** The first quiet attempt comes after this long, each next one after twice as long, up to the limit. */
const FIRST_MS = 15_000;
const LAST_MS = 5 * 60 * 1000;

/**
 * For a page whose lists may not come. The page tells through `setFailed` how
 * its asking ended, and asks again whenever `again` changes: at once when the
 * network is back, now and then on its own, and when the viewer presses the
 * button (`retry`), which also puts the page back to loading.
 */
export function useAskAgain() {
  const [failed, setFailed] = useState(false);
  const [again, setAgain] = useState(0);
  const quiet = useRef(0);

  const retry = useCallback(() => {
    quiet.current = 0;
    setFailed(false);
    setAgain((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!failed) return;
    const ask = () => setAgain((n) => n + 1);
    const timer = window.setTimeout(
      () => {
        quiet.current += 1;
        ask();
      },
      Math.min(FIRST_MS * 2 ** quiet.current, LAST_MS),
    );
    window.addEventListener("online", ask);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", ask);
    };
  }, [failed, again]);

  return { failed, setFailed, again, retry };
}
