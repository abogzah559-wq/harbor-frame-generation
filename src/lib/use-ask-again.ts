import { useCallback, useEffect, useRef, useState } from "react";
import { isPlaying } from "@/lib/image-cache";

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
    if (!failed) {
      quiet.current = 0;
      return;
    }
    let timer = 0;
    const wait = () => {
      timer = window.setTimeout(
        () => {
          // Nobody sees the page now.
          if (document.hidden || isPlaying()) return wait();
          quiet.current += 1;
          setAgain((n) => n + 1);
        },
        Math.min(FIRST_MS * 2 ** quiet.current, LAST_MS),
      );
    };
    // The first question can still be too early for the new connection: short
    // pauses again from here on.
    const online = () => {
      quiet.current = 0;
      setAgain((n) => n + 1);
    };
    wait();
    window.addEventListener("online", online);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", online);
    };
  }, [failed, again]);

  return { failed, setFailed, again, retry };
}
