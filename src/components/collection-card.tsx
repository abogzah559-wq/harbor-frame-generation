import { Layers } from "lucide-react";
import { useRef } from "react";
import { hasArabic } from "@/lib/arabic-text";
import { catalogCollection, catalogPicture } from "@/lib/collections-catalog";
import { useT } from "@/lib/i18n";
import { get } from "@/lib/providers/tmdb/tmdb-client";
import { tmdbCollection, tmdbSearchCollectionId } from "@/lib/providers/tmdb";
import { useSettings } from "@/lib/settings";
import { useUntilFound } from "@/lib/until-found";
import { useView } from "@/lib/view";
import { useNear } from "@/lib/visibility";
import { FitText } from "./fit-text";
import { TileCard, TilePicture } from "./tile-card";

type Series = { id: number; count: number; backdrop?: string; arabic?: string };

/** What TMDB says about a series; `named`: its Arabic name is known already.
 *  Null when it cannot be told now. */
async function askTmdb(key: string, id: number, name: string, named: boolean): Promise<Series | null> {
  let c = await tmdbCollection(key, id);
  if (!c) {
    // TMDB gives a series another number now and then; the name stays.
    const other = await tmdbSearchCollectionId(key, name);
    if (other != null && other !== id) c = await tmdbCollection(key, other);
  }
  if (!c) return null;
  const { name: own } = c;
  const told = named || hasArabic(own) ? own : (await get<{ name?: string }>(key, `collection/${c.id}`, { language: "ar" }))?.name;
  return { id: c.id, count: c.parts.length, backdrop: c.backdrop, arabic: hasArabic(told) ? told : undefined };
}

export function CollectionCard({
  id,
  name,
  knownBackdrop,
  knownCount,
}: {
  id: number;
  name: string;
  knownBackdrop?: string | null;
  knownCount?: number | null;
}) {
  const { settings } = useSettings();
  const { openCollection, openMeta } = useView();
  const t = useT();
  const ref = useRef<HTMLButtonElement>(null);
  const near = useNear(ref);
  // The series of our own list have one picture and one Arabic name for
  // everybody, with a key or without.
  const ours = catalogCollection(id);
  const written = t(ours?.name ?? name);
  const named = hasArabic(written);
  const { found } = useUntilFound<Series>({
    id: `${id}:${name}`,
    known: () => null,
    ask: () => askTmdb(settings.tmdbKey, id, name, named),
    el: ref,
    active: near && !!settings.tmdbKey && id !== 0 && !(named && knownCount != null && (ours || knownBackdrop)),
  });
  const theirs = knownBackdrop ?? found?.backdrop;
  const backdrop = ours ? catalogPicture(ours) : theirs;
  const count = knownCount ?? found?.count;

  const hue = (id * 47) % 360;
  const from = `oklch(0.42 0.13 ${hue})`;
  const to = `oklch(0.15 0.06 ${hue})`;

  return (
    <TileCard
      ref={ref}
      onClick={() =>
        ours?.film && !id ? openMeta({ id: ours.film, type: "movie", name: ours.name }) : openCollection(found?.id ?? id)
      }
      faceClassName=""
      faceStyle={{ backgroundImage: `linear-gradient(140deg, ${from}, ${to})` }}
    >
      {backdrop && <TilePicture owner={`collection:${id}:${name}`} url={backdrop} spare={[theirs]} />}
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/30 to-transparent" />
      <span className="absolute end-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 text-caption font-semibold text-white/85">
        <Layers size={14} strokeWidth={2} />
        {count != null ? t("{count} films", { count }) : t("Collection")}
      </span>
      <span className="harbor-tile-title absolute inset-x-5 bottom-4 block">
        <FitText as="h3" lines={2} className="font-display text-title font-bold leading-[1.35] text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.7)]">
          {named ? written : (found?.arabic ?? written)}
        </FitText>
      </span>
    </TileCard>
  );
}
