/**
 * The pictures chosen for each anime, kept on this machine: a title is searched
 * once, and has the same picture wherever it is shown and after a restart.
 */
import { registerCache } from "@/lib/memory-profiler";
import { whenIdle } from "@/lib/when-idle";
import type { Kind } from "./choose";

export type Sized = { url: string; width: number; height: number };

export type Choice = {
  /** null: there is none that is large enough */
  url: string | null;
  card?: string;
  /** of a backdrop that is not large enough: the one to draw at its own size, null
   *  when there is none; not there in what was kept before there were such */
  part?: Sized | null;
  /** the poster's width, when it is too small to fill a card; a card's always */
  narrow?: number;
  /** how many pixels the card needed that it was searched for */
  need?: number;
  /** large enough for where it is drawn */
  sharp: boolean;
  /** 0: not every source has answered, another search will follow */
  at: number;
  /** the user's keys it was searched with: another one can open better sources */
  keys: string;
};
/** One title under all its ids. */
type Title = { ids: string[] } & Partial<Record<Kind, Choice>>;

const STORE_KEY = "harbor.anime-art.v1";
const MOST = 800;

/** By the first id of each title; the last seen are at the end. */
let titles: Map<string, Title> | null = null;
/** Every id → the first one of its title. */
const firstIds = new Map<string, string>();
/** Those seen since the start. */
const seen = new Set<string>();
let writing = false;
const listeners = new Set<() => void>();

registerCache("anime:art", () => titles?.size ?? 0);

function all(): Map<string, Title> {
  if (titles) return titles;
  titles = new Map();
  try {
    for (const t of JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]") as Title[]) add(t);
  } catch {
    /* searched again */
  }
  return titles;
}

function add(t: Title): void {
  const known = titles!;
  known.delete(t.ids[0]);
  known.set(t.ids[0], t);
  for (const id of t.ids) firstIds.set(id, t.ids[0]);
  if (known.size <= MOST) return;
  const [unused] = known.values();
  known.delete(unused.ids[0]);
  for (const id of unused.ids) firstIds.delete(id);
}

function find(id: string): Title | undefined {
  const known = all();
  return known.get(firstIds.get(id) ?? id);
}

/** The same object every time, until there is another choice. */
export function readChoice(kind: Kind, id: string): Choice | null {
  const title = find(id);
  if (title && !seen.has(title.ids[0])) {
    seen.add(title.ids[0]);
    add(title);
  }
  return title?.[kind] ?? null;
}

export function onChoice(cb: () => void): () => void {
  listeners.add(cb);
  return () => void listeners.delete(cb);
}

export function keepChoice(kind: Kind, ids: string[], choice: Choice): void {
  const before = ids.map(find).find((t) => !!t);
  // The first id stays the first: the title is stored under it.
  add({ ...before, ids: [...new Set([...(before?.ids ?? []), ...ids])], [kind]: choice });
  for (const tell of listeners) tell();
  if (writing) return;
  writing = true;
  whenIdle(() => {
    writing = false;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify([...all().values()]));
    } catch {
      /* no room: searched again after the next start */
    }
  });
}
