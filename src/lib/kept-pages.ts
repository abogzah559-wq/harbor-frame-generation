/**
 * What a page showed last time, kept on this machine: it is there at once when
 * the page is opened again, and what it is now takes its place when it comes.
 */
import { activeProfileId } from "@/lib/active-profile-id";
import type { Meta } from "@/lib/cinemeta";
import { whenIdle } from "@/lib/when-idle";

const STORE_KEY = "harbor.pages.v1";
const MOST_PAGES = 200;
const MOST_TITLES = 24;

type Kept = [id: string, value: unknown][];
let kept: Map<string, unknown> | null = null;

function all(): Map<string, unknown> {
  if (kept) return kept;
  try {
    kept = new Map(JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]") as Kept);
  } catch {
    kept = new Map();
  }
  return kept;
}

/** What one profile saw is not shown to another. */
const own = (id: string) => `${activeProfileId()}:${id}`;

export function keptPage<T>(id: string | undefined): T | null {
  return id ? ((all().get(own(id)) as T | undefined) ?? null) : null;
}

/** `ahead`: nobody has opened it yet. It goes before all that somebody did. */
export function keepPage(id: string | undefined, value: unknown, ahead = false): void {
  if (!id) return;
  const pages = all();
  // Opened in the meantime: what was seen there is more than what was made ready.
  if (ahead && pages.has(own(id))) return;
  // The ones used last are at the end.
  pages.delete(own(id));
  if (ahead) kept = new Map([[own(id), value], ...pages]);
  else pages.set(own(id), value);
  trim(all());
  // Many are made ready one after another: they are written together.
  if (ahead) setTimeout(save, 20_000);
  else save();
}

/** Whether one more can be made ready without taking the place of another. */
export const roomAhead = (): boolean => all().size < MOST_PAGES;

function trim(pages: Map<string, unknown>): void {
  for (const first of pages.keys()) {
    if (pages.size <= MOST_PAGES) break;
    pages.delete(first);
  }
}

/** What the page showed is not there any more. */
export function forgetPage(id: string): void {
  if (all().delete(own(id))) save();
}

let saving = false;
/** Several pages kept in one go are written once. */
function save(): void {
  if (saving) return;
  saving = true;
  whenIdle(() => {
    saving = false;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify([...all()]));
    } catch {
      /* no room: the page is asked for again next time */
    }
  });
}

/** What a card needs of a title. */
export function briefly(metas: Meta[], most = MOST_TITLES): Meta[] {
  return metas.slice(0, most).map((m) => ({
    id: m.id,
    type: m.type,
    name: m.name,
    releaseTitle: m.releaseTitle,
    poster: m.poster,
    background: m.background,
    originalLanguage: m.originalLanguage,
    releaseInfo: m.releaseInfo,
    releaseDate: m.releaseDate,
    imdbRating: m.imdbRating,
    genres: m.genres,
    addonOrigin: m.addonOrigin,
  }));
}
