import { useCallback, useEffect, useRef, useState } from "react";
import type { Meta } from "@/lib/cinemeta";
import { briefly, keepPage, keptPage } from "@/lib/kept-pages";
import { unanswered } from "./unanswered";

export type Fetcher = (page: number) => Promise<Meta[]>;

type Pages = {
  /** null: nothing has come yet */
  metas: Meta[] | null;
  page: number;
  more: boolean;
  error: string | null;
  /** questions in a row without an answer */
  failures: number;
};

const NO_ANSWER = "Failed to fetch";
const MOST_PAGES = 40;
/** The first page is asked for again after these, before the list counts as empty. */
const AGAIN_MS = [1500, 5000];
/** A list that does not answer is asked again after this, and a little later each time. */
const RETRY_MS = 15_000;
const LONGEST_RETRY_MS = 120_000;
/** So many pages in a row may hold nothing new: lists overlap. */
const REPEATS = 5;

/** `now` with the titles of `page`; the first page takes the place of a kept one. */
export function withPage(now: Pages, got: Meta[], page: number): Pages {
  const before = page === 1 ? [] : (now.metas ?? []);
  const here = new Set(before.map((m) => m.id));
  const fresh = got.filter((m) => m?.id && !here.has(m.id) && !!here.add(m.id));
  // A list does not become empty because it did not answer.
  if (page === 1 && fresh.length === 0) return { ...now, metas: now.metas ?? [], page, more: false, error: null, failures: 0 };
  return { metas: [...before, ...fresh], page, more: got.length > 0 && page < MOST_PAGES, error: null, failures: 0 };
}

const asking = new Map<string, Promise<Meta[]>>();

/** The first page of a list. Asked for twice at the same time (made ready, and opened
 *  meanwhile) it is asked for once. */
export function firstPage(id: string | undefined, fetcher: Fetcher): Promise<Meta[]> {
  if (!id) return fetcher(1);
  let answer = asking.get(id);
  if (!answer) {
    answer = fetcher(1).finally(() => asking.delete(id));
    asking.set(id, answer);
  }
  return answer;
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
    failures: 0,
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
        const before = unanswered();
        got = await (page === 1 ? firstPage(keepAs, ask) : ask(page));
        if (got.length === 0 && unanswered() !== before) error = NO_ANSWER;
      } catch (e) {
        got = [];
        error = e instanceof Error ? e.message : String(e);
      }
      if (got.some((m) => m?.id && !here.has(m.id))) break;
      if (got.length === 0) {
        if ((page > 1 && !error) || from.failures > 0 || again === AGAIN_MS.length) break;
        await wait(AGAIN_MS[again++]);
      } else if (++repeats === REPEATS) {
        got = [];
        break;
      } else page++;
    }
    busy.current = false;
    if (gone.current) return;
    if (error) return setPages((now) => ({ ...now, metas: now.metas ?? [], error, failures: now.failures + 1 }));
    if (page === 1 && got.length > 0) keepPage(keepAs, briefly(got));
    setPages((now) => withPage(now, got, page));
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
  const { failures } = pages;
  useEffect(() => {
    if (!active || failures === 0) return;
    const timer = window.setTimeout(() => void next(), Math.min(LONGEST_RETRY_MS, RETRY_MS * failures));
    return () => window.clearTimeout(timer);
  }, [active, failures, next]);

  return { ...pages, next };
}
