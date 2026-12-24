import { useCallback, useEffect, useRef, useState } from "react";
import type { Meta } from "@/lib/cinemeta";
import { briefly, keepPage, keptPage } from "@/lib/kept-pages";

export type Fetcher = (page: number) => Promise<Meta[]>;

type Pages = {
  /** null: nothing has come yet */
  metas: Meta[] | null;
  page: number;
  more: boolean;
  error: string | null;
};

const MOST_PAGES = 40;
/** The first page is asked for again after these, before the list counts as empty. */
const AGAIN_MS = [1500, 5000];
/** So many pages in a row may hold nothing new: lists overlap. */
const REPEATS = 5;

/** `now` with the titles of `page`; the first page takes the place of a kept one. */
export function withPage(now: Pages, got: Meta[], page: number): Pages {
  const before = page === 1 ? [] : (now.metas ?? []);
  const here = new Set(before.map((m) => m.id));
  const fresh = got.filter((m) => m?.id && !here.has(m.id) && !!here.add(m.id));
  // A list does not become empty because it did not answer.
  if (page === 1 && fresh.length === 0) return { ...now, metas: now.metas ?? [], page, more: false };
  return { metas: [...before, ...fresh], page, more: got.length > 0 && page < MOST_PAGES, error: null };
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** A list that comes in pages. With an `id` its first page is kept: it is there
 *  at once the next time. `active`: it is near the screen. */
export function usePages({ id, fetcher, initial, active = true }: { id?: string; fetcher: Fetcher; initial?: Meta[]; active?: boolean }) {
  const [pages, setPages] = useState<Pages>(() => ({
    metas: initial?.length ? initial : keptPage<Meta[]>(id),
    page: initial?.length ? 1 : 0,
    more: true,
    error: null,
  }));
  const latest = useRef({ pages, fetcher, id });
  latest.current = { pages, fetcher, id };
  const busy = useRef(false);
  const gone = useRef(false);

  const next = useCallback(async () => {
    const { pages: from, fetcher: ask, id: keepAs } = latest.current;
    if (busy.current || !from.more) return;
    busy.current = true;
    const here = new Set(from.page === 0 ? [] : from.metas?.map((m) => m.id));
    let page = from.page + 1;
    let got: Meta[] = [];
    let error: string | null = null;
    for (let again = 0, repeats = 0; !gone.current; ) {
      try {
        error = null;
        got = await ask(page);
      } catch (e) {
        got = [];
        error = e instanceof Error ? e.message : String(e);
      }
      if (got.some((m) => m?.id && !here.has(m.id))) break;
      if (got.length === 0) {
        if (page > 1 || again === AGAIN_MS.length) break;
        await wait(AGAIN_MS[again++]);
      } else if (++repeats === REPEATS) {
        got = [];
        break;
      } else page++;
    }
    busy.current = false;
    // A further page that did not come is asked for again at the next scroll.
    if (gone.current || (error && page > 1)) return;
    if (page === 1 && got.length > 0) keepPage(keepAs, briefly(got));
    setPages((now) => ({ ...withPage(now, got, page), error }));
  }, []);

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);
  useEffect(() => {
    if (active && latest.current.pages.page === 0) void next();
  }, [active, next]);

  return { ...pages, next };
}
