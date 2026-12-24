import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { library, type LibraryItem } from "@/lib/stremio";
import { useAskAgain } from "@/lib/use-ask-again";

/** What the Stremio library held at the time `asked`. */
type Answer = { items: LibraryItem[]; asked: number };
const NOTHING: Answer = { items: [], asked: 0 };

/** The Stremio library, and whether it has answered yet: an empty one is told
 *  apart from one that is still coming or that nobody could reach. */
export function useStremioLibrary() {
  const { authKey } = useAuth();
  const { failed, setFailed, again, retry } = useAskAgain();
  const [answer, setAnswer] = useState<Answer | null>(null);

  // One account's titles are not shown in another's list.
  useEffect(() => setAnswer(authKey ? null : NOTHING), [authKey]);

  useEffect(() => {
    if (!authKey) {
      setFailed(false);
      return;
    }
    let cancelled = false;
    const asked = Date.now();
    library(authKey).then(
      (items) => {
        if (cancelled) return;
        setAnswer({ items, asked });
        setFailed(false);
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [authKey, again, setFailed]);

  const drop = useCallback((id: string) => {
    setAnswer((was) => was && { ...was, items: was.items.filter((i) => i._id !== id) });
  }, []);

  return { ...(answer ?? NOTHING), loading: !answer && !failed, failed, again, retry, drop };
}
