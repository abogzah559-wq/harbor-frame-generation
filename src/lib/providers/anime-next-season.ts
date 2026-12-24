import type { Meta } from "@/lib/cinemeta";
import { buildFranchise } from "@/lib/providers/anime-franchise";
import { kitsuAnime } from "@/lib/providers/kitsu";

type Around = { before: Meta[]; after: Meta[] };
type Saved = Record<string, Around & { at: number }>;

const KEY = "harbor.anime.seasons.v1";
/** A new season is there a day later at most. */
const FRESH_MS = 24 * 60 * 60 * 1000;
/** One without other seasons, or one that could not be asked. */
const ALONE_MS = 10 * 60 * 1000;
const KEPT = 60;
const NONE: Around = { before: [], after: [] };

const asked = new Map<number, Promise<Around>>();

function readSaved(): Saved {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? "{}") as Saved | null) ?? {};
  } catch {
    return {};
  }
}

function save(kitsuId: number, around: Around): void {
  const newest = Object.entries(readSaved()).sort((a, b) => b[1].at - a[1].at).slice(0, KEPT - 1);
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...Object.fromEntries(newest), [kitsuId]: { ...around, at: Date.now() } }));
  } catch {
    /* asked for again next time */
  }
}

async function look(kitsuId: number): Promise<Around> {
  const saved = readSaved()[kitsuId];
  if (saved && Date.now() - saved.at < (saved.before.length + saved.after.length > 0 ? FRESH_MS : ALONE_MS)) return saved;
  const anime = await kitsuAnime(kitsuId);
  if (!anime) return NONE;
  const seasons = (await buildFranchise(kitsuId, anime)).filter((f) => f.place.kind === "season");
  const here = seasons.findIndex((f) => f.isCurrent);
  const metas = seasons.map(({ meta: { id, type, name, poster, background }, isUpcoming }) => ({
    meta: { id, type, name, poster, background } as Meta,
    isUpcoming,
  }));
  const shown = (list: typeof metas) => list.filter((s) => !s.isUpcoming).map((s) => s.meta);
  const around = here < 0 ? NONE : { before: shown(metas.slice(0, here)), after: shown(metas.slice(here + 1)) };
  save(kitsuId, around);
  return around;
}

/** The seasons of the same story, each an entry of its own, that come before and after. */
export function seasonsAround(kitsuId: number): Promise<Around> {
  const here = asked.get(kitsuId);
  if (here) return here;
  const asking = look(kitsuId)
    .catch(() => NONE)
    .finally(() => asked.delete(kitsuId));
  asked.set(kitsuId, asking);
  return asking;
}
