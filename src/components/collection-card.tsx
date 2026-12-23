import { Layers } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getUiLanguage, useT } from "@/lib/i18n";
import { get } from "@/lib/providers/tmdb/tmdb-client";
import { collectionNameMatches, tmdbCollection, tmdbSearchCollectionId } from "@/lib/providers/tmdb";
import { useSettings } from "@/lib/settings";
import { useView } from "@/lib/view";
import { whenNear } from "@/lib/visibility";
import { TileCard, TilePicture } from "./tile-card";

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
  const { openCollection } = useView();
  const t = useT();
  const ref = useRef<HTMLButtonElement>(null);
  const [inView, setInView] = useState(false);
  const [backdrop, setBackdrop] = useState<string | null>(knownBackdrop ?? null);
  const [count, setCount] = useState<number | null>(knownCount ?? null);
  const [resolvedId, setResolvedId] = useState<number>(id);
  const [localName, setLocalName] = useState<string | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return whenNear(el, () => setInView(true));
  }, []);

  useEffect(() => {
    if (!inView) return;
    if (knownBackdrop && knownCount != null && getUiLanguage() !== "ar") return;
    let cancelled = false;
    void (async () => {
      let c = id > 0 ? await tmdbCollection(settings.tmdbKey, id).catch(() => null) : null;
      if (!c || (id <= 0 && !collectionNameMatches(c.name, name))) {
        const healedId = await tmdbSearchCollectionId(settings.tmdbKey, name).catch(() => null);
        if (healedId != null && healedId !== id) {
          c = await tmdbCollection(settings.tmdbKey, healedId).catch(() => null);
        }
      }
      if (cancelled || !c) return;
      setBackdrop((prev) => c.backdrop ?? prev);
      setCount(c.parts.length);
      setResolvedId(c.id);
      // the collection's name in Arabic when the app is in Arabic and TMDB has it
      if (getUiLanguage() === "ar") {
        const ar = /[\u0600-\u06FF]/.test(c.name ?? "")
          ? c.name
          : (await get<{ name?: string }>(settings.tmdbKey, `collection/${c.id}`, { language: "ar" }).catch(() => null))?.name;
        if (!cancelled && ar && /[\u0600-\u06FF]/.test(ar)) setLocalName(ar);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [inView, id, name, settings.tmdbKey, knownBackdrop, knownCount]);

  const hue = ((id || name.length * 37) * 47) % 360;
  const from = `oklch(0.42 0.13 ${hue})`;
  const to = `oklch(0.15 0.06 ${hue})`;

  return (
    <TileCard
      ref={ref}
      onClick={() => {
        if (resolvedId > 0) openCollection(resolvedId);
      }}
      faceClassName=""
      faceStyle={{ background: `linear-gradient(140deg, ${from}, ${to})` }}
    >
      {backdrop && <TilePicture owner={`collection:${id}:${name}`} url={backdrop} />}
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/30 to-transparent" />
      <span className="absolute start-3.5 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/40 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white/85 backdrop-blur-md">
        <Layers size={11} strokeWidth={2.4} />
        {count != null ? t("{count} films", { count }) : t("Collection")}
      </span>
      <h3 className="harbor-tile-title absolute inset-x-4 bottom-3.5 font-display text-[21px] font-medium leading-[1.08] tracking-tight text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.7)]">
        {localName ?? t(name)}
      </h3>
    </TileCard>
  );
}
