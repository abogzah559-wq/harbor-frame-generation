import { splitSeason, type SeasonName } from "./anime-season";

/**
 * The entries of the anime sites that belong together, put in the order a series
 * is watched in: its seasons with their parts, then its films and specials, then
 * the other series of the same story.
 */

export type WorkFormat = "TV" | "TV_SHORT" | "ONA" | "OVA" | "SPECIAL" | "MOVIE" | "MUSIC";

/** One entry of an anime site. */
export type Work = {
  id: number;
  /** null for what is only announced */
  format: WorkFormat | null;
  english?: string;
  romaji?: string;
  episodes?: number;
  minutes?: number;
  /** YYYY-MM-DD */
  date?: string;
  /** TheTVDB has one entry for the whole show; its season 0 is the specials. */
  tvdb?: number;
  tvdbSeason?: number;
};

/** BESIDE is another telling of the story, or a series about others in it. */
export type Relation = "SEQUEL" | "PREQUEL" | "PARENT" | "SIDE_STORY" | "BESIDE";
export type Link = { relation: Relation; to: number };
export type LinksOf = (id: number) => Link[] | undefined;

export type Place =
  | { kind: "season"; season: number; part?: number; final?: boolean; named: boolean }
  | { kind: "movie" | "ova" | "special" | "announced" | "series" };

export type Placed = { work: Work; place: Place };

/** A clip of a few minutes, next to a series with whole episodes. */
const CLIP_MINUTES = 9;
const WHOLE_EPISODE_MINUTES = 15;
const FILM_MINUTES = 40;
const OVA_MINUTES = 20;
const NO_DATE = "9999";

const isRun = (r: Relation) => r === "SEQUEL" || r === "PREQUEL";

/** How far from the story itself: in its run, in a side story of it, beside it. */
type Distance = 0 | 1 | 2;

/** A side story does not lead up again: the other parent of a film where two
 *  heroes meet is another series. What is beside leads on to its own run only. */
function distanceOver(relation: Relation, from: Distance): Distance | null {
  if (isRun(relation)) return from;
  if (relation === "SIDE_STORY") return from < 2 ? 1 : null;
  if (from > 0) return null;
  return relation === "BESIDE" ? 2 : 0;
}

type Step = {
  id: number;
  distance: Distance;
  /** the other show it was reached through */
  of?: number | string;
  by?: Relation;
  before?: Work;
};

/** Every work once, the nearest first. `next` says null for one that can only be
 *  told from another side. */
function walk(from: Step[], next: (at: Step) => Step[] | null): void {
  const waiting: Step[][] = [[...from], [], [], []];
  const seen = new Set<number>();
  for (;;) {
    const at = waiting.find((list) => list.length > 0)?.shift();
    if (!at) return;
    const steps = seen.has(at.id) ? null : next(at);
    if (!steps) continue;
    seen.add(at.id);
    for (const step of steps) if (!seen.has(step.id)) waiting[step.of === undefined ? step.distance : 3].push(step);
  }
}

/** What can be reached from a work. `unknown` are those whose own relations have
 *  not been read yet. */
export function family(root: number, linksOf: LinksOf): { ids: number[]; unknown: number[] } {
  const ids: number[] = [];
  walk([{ id: root, distance: 0 }], ({ id, distance: from }) => {
    ids.push(id);
    return (linksOf(id) ?? []).flatMap(({ relation, to }) => {
      const distance = distanceOver(relation, from);
      return distance === null ? [] : { id: to, distance };
    });
  });
  return { ids, unknown: ids.filter((id) => !linksOf(id)) };
}

const key = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const titles = (w: Work) => [w.english, w.romaji].map((x) => (x ? splitSeason(x) : undefined));

const isSerial = (w: Work) => w.format === "TV" || w.format === "TV_SHORT" || w.format === "ONA";
const isClip = (w: Work, beside: Work) =>
  (w.minutes ?? CLIP_MINUTES) < CLIP_MINUTES && (beside.minutes ?? 0) >= WHOLE_EPISODE_MINUTES;
/** Has the shape of a season, whatever show it is of. */
const looksLikeASeason = (w: Work, beside: Work) =>
  (w.tvdbSeason ?? 0) > 0 ? w.format !== "MOVIE" && w.format !== "MUSIC" : isSerial(w) && w.episodes !== 1 && !isClip(w, beside);

const sameName = (a: Work, b: Work, read: (n: SeasonName) => string) => {
  const [x, y] = [titles(a), titles(b)];
  return x.some((n, i) => n && y[i] && key(read(n)) === key(read(y[i])));
};

/** The last part of a series is sometimes shown as two long specials. */
const isPartOf = (w: Work, before: Work) =>
  (w.format === "SPECIAL" || w.format === "ONA") &&
  (w.minutes ?? 0) >= FILM_MINUTES &&
  titles(w).some((n, i) => {
    const b = titles(before)[i];
    return n && b && key(n.base) === key(b.base) && (n.final ? b.final : n.season && n.season === b.season);
  });

/** The work whose series the page is about: the root, or what it is a side story of. */
function anchorOf(root: Work, works: Map<number, Work>, linksOf: LinksOf): Work | undefined {
  const run = new Set([root.id]);
  if (looksLikeASeason(root, root)) {
    if ((root.tvdbSeason ?? 0) > 0) return root;
    // The later runs of a clip show name no parent, their first one does.
    if (root.tvdb === undefined) {
      for (const id of run) for (const { relation, to } of linksOf(id) ?? []) if (isRun(relation) && isSerial(works.get(to) ?? root)) run.add(to);
    }
    if (![...run].some((id) => linksOf(id)?.some((l) => l.relation === "PARENT"))) return root;
  }
  const found: Work[] = [];
  const seen = new Set([root.id]);
  for (const id of seen) {
    for (const { to } of linksOf(id) ?? []) {
      const w = works.get(to);
      if (!w || seen.has(to)) continue;
      seen.add(to);
      if (!run.has(to) && looksLikeASeason(w, root)) found.push(w);
    }
  }
  const near = found.filter((w) => root.tvdb === undefined || w.tvdb === root.tvdb);
  return near.find(isSerial) ?? near[0] ?? found.find(isSerial) ?? found[0] ?? (isSerial(root) ? root : undefined);
}

const byDate = (a: Work, b: Work) => (a.date ?? NO_DATE).localeCompare(b.date ?? NO_DATE);

/** Announced seasons without a date stay in the order they follow each other. */
function inOrder(list: Work[], linksOf: LinksOf): Work[] {
  const sorted = [...list].sort(byDate);
  const dated = sorted.filter((w) => w.date);
  const left = sorted.filter((w) => !w.date);
  while (left.length > 0) {
    const next = left.findIndex((w) => (linksOf(w.id) ?? []).every((l) => l.relation !== "PREQUEL" || !left.some((x) => x.id === l.to)));
    dated.push(...left.splice(Math.max(next, 0), 1));
  }
  return dated;
}

function numbered(seasons: Work[]): Placed[] {
  const out: Array<{ work: Work; season: number; final: boolean }> = [];
  const bases = new Set<string>();
  // Of some shows TheTVDB counts other seasons than the titles do: then its
  // numbers only say what belongs together.
  let agrees = true;
  for (const work of seasons) {
    const names = titles(work);
    const prev = out.at(-1);
    const least = prev?.season ?? 1;
    const inTitle = names.find((n) => n?.season && n.season >= least && (!prev || bases.has(key(n.base))))?.season;
    const final = names.some((n) => n?.final);
    const hint = work.tvdbSeason;
    const next = agrees && hint && hint > least ? hint : least + 1;
    let season: number;
    if (inTitle) season = inTitle;
    else if (!prev) season = hint ?? 1;
    else if (final && prev.final) season = prev.season;
    else if (final) season = next;
    else if (hint && prev.work.tvdbSeason) season = hint === prev.work.tvdbSeason ? prev.season : next;
    else season = goesOn(prev.work, work, seasons[0]) ? prev.season : next;
    if (hint !== season && (hint || !prev)) agrees = agrees && hint === season;
    for (const n of names) if (n) bases.add(key(n.base));
    out.push({ work, season, final: final || (!!prev?.final && prev.season === season) });
  }
  const show = titles(seasons[0]).map((n) => n && key(n.base));
  return out.map(({ work, season, final }) => {
    const run = out.filter((o) => o.season === season);
    const named = work !== seasons[0] && !titles(work).some((n, i) => n && key(n.base) === show[i] && !n.subtitle);
    return {
      work,
      place: {
        kind: "season",
        season,
        named,
        ...(run.length > 1 ? { part: run.findIndex((o) => o.work === work) + 1 } : {}),
        ...(final ? { final } : {}),
      },
    };
  });
}

/** The second part of the season before it, by its title. */
function goesOn(before: Work, work: Work, first: Work): boolean {
  if (sameName(before, work, (n) => n.base) && titles(work).some((n) => (n?.part ?? 0) > 1)) return true;
  const noNumbers = (n: SeasonName) => `${n.base} ${n.subtitle ?? ""}`.replace(/\d+(?:st|nd|rd|th)?/gi, "");
  if (/\d/.test(work.english ?? work.romaji ?? "") && sameName(before, work, noNumbers)) return true;
  const [x, y, show] = [titles(before), titles(work), titles(first)];
  return x.some((n, i) => n && y[i] && key(n.base) !== key(show[i]?.base ?? "") && y[i].base !== n.base && y[i].base.startsWith(n.base));
}

function kindOf(w: Work): "movie" | "ova" | "special" | "announced" {
  if (w.format === "MOVIE") return "movie";
  if (w.format === "OVA") return "ova";
  return w.format === null ? "announced" : "special";
}

export function arrange(rootId: number, works: Map<number, Work>, linksOf: LinksOf): Placed[] {
  const root = works.get(rootId);
  if (!root) return [];
  const anchor = anchorOf(root, works, linksOf) ?? root;
  const show = anchor.tvdb ?? tvdbNear(anchor, works, linksOf);
  const isOurs = (w: Work) => show !== undefined && w.tvdb === show;

  const seasons = new Set<Work>();
  if (looksLikeASeason(anchor, anchor)) seasons.add(anchor);
  for (const id of family(rootId, linksOf).ids) {
    const w = works.get(id);
    if (w && isOurs(w) && (w.tvdbSeason ?? 0) > 0 && looksLikeASeason(w, anchor)) seasons.add(w);
  }
  const extras = new Set<Work>();
  /** a series of its own, and the show it stands for */
  const others = new Map<Work, number | string>();

  const starts = [...(seasons.size > 0 ? seasons : [root])].map(({ id }): Step => ({ id, distance: 0 }));
  walk(starts, ({ id, distance, of, by, before }) => {
    const w = works.get(id);
    if (!w || w.format === "MUSIC") return null;
    const serial = looksLikeASeason(w, anchor);
    const elsewhere = serial && w.tvdb !== undefined && !isOurs(w) && !(distance === 0 && sameName(w, anchor, (n) => n.base));
    let its = of;
    if (seasons.has(w)) {
      // already in its place
    } else if (by === "SIDE_STORY" || !by) {
      extras.add(w);
      if (elsewhere) return [];
    } else if (serial && (of !== undefined || elsewhere || by === "BESIDE" || by === "PARENT")) {
      if (distance === 1) return null;
      its = w.tvdb ?? of ?? `alone ${w.id}`;
      others.set(w, its);
    } else if (of !== undefined) {
      // A film of the other series, on the way to the next one.
    } else if (distance === 0 && w.tvdbSeason !== 0 && (serial || (w.tvdbSeason === undefined && before && isPartOf(w, before)))) {
      seasons.add(w);
    } else if (distance < 2 || (w.minutes ?? 0) >= (w.format === "MOVIE" ? FILM_MINUTES : OVA_MINUTES)) {
      extras.add(w);
    }
    return (linksOf(id) ?? []).flatMap(({ relation, to }): Step[] => {
      if ((relation === "PARENT" && w !== root) || (its !== undefined && !isRun(relation))) return [];
      const next = distanceOver(relation, distance);
      return next === null ? [] : [{ id: to, distance: next, of: its, by: relation, before: w }];
    });
  });
  if (!seasons.has(root) && !others.has(root)) extras.add(root);
  // Listed as a special at TheTVDB, it is only a season for want of another.
  if (anchor.tvdbSeason === 0 && seasons.size > 1 && seasons.delete(anchor)) extras.add(anchor);

  const firsts = new Map(others.has(root) ? [[others.get(root)!, root]] : []);
  for (const w of inOrder([...others.keys()], linksOf)) if (!firsts.has(others.get(w)!)) firsts.set(others.get(w)!, w);
  return [
    ...(seasons.size > 0 ? numbered(inOrder([...seasons], linksOf)) : []),
    ...inOrder([...extras], linksOf).map((work): Placed => ({ work, place: { kind: kindOf(work) } })),
    ...[...firsts.values()].map((work): Placed => ({ work, place: { kind: "series" } })),
  ];
}

/** An announced season has no number at TheTVDB yet: that of the one before it. */
function tvdbNear(anchor: Work, works: Map<number, Work>, linksOf: LinksOf): number | undefined {
  const queue = [anchor.id];
  for (let i = 0; i < queue.length; i++) {
    for (const { relation, to } of linksOf(queue[i]) ?? []) {
      const w = works.get(to);
      if (!w || queue.includes(to) || !isRun(relation)) continue;
      if (w.tvdb !== undefined && isSerial(w)) return w.tvdb;
      queue.push(to);
    }
  }
  return undefined;
}
