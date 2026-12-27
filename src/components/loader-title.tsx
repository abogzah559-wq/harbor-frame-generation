import { FitText } from "@/components/fit-text";
import { Kashida } from "@/components/kashida";
import { useArabicLogo } from "@/lib/arabic-logo";
import { useArabicMeta } from "@/lib/arabic-meta";
import { useArabicEpisode } from "@/lib/arabic-text";
import type { Meta } from "@/lib/cinemeta";
import { useT } from "@/lib/i18n";
import { namedEpisode } from "@/lib/shown-episode";
import { usePicture } from "@/lib/image-cache/use-picture";
import type { PlayEpisode } from "@/lib/view";

/** What a waiting screen is waiting for, in its middle: the title's Arabic logo
 *  or its name, and under it the episode. A channel has a logo of its own. */
export function LoaderTitle({ meta, episode: given }: { meta: Meta; episode?: PlayEpisode }) {
  const episode = namedEpisode(meta, given);
  const { name } = useArabicMeta(meta);
  const arabic = useArabicLogo(meta);
  const logo = meta.id.startsWith("iptv:") ? meta.logo : arabic;
  const { shown, onBroken } = usePicture([logo], { owner: logo ?? "", urgent: "first" });
  return (
    <>
      {shown ? (
        <img
          src={shown.src}
          alt={name}
          draggable={false}
          onError={onBroken}
          className="max-h-44 w-auto max-w-[72%] animate-loader-pulse object-contain drop-shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
        />
      ) : (
        <FitText
          as="p"
          data-no-translate
          lines={2}
          min={0.5}
          className="title-room w-full max-w-[1100px] animate-loader-pulse text-center font-display text-[68px] font-bold leading-[1.4] text-ink drop-shadow-[0_18px_45px_rgba(0,0,0,0.6)]"
        >
          <Kashida>{name}</Kashida>
        </FitText>
      )}
      {episode && <EpisodeLine episode={episode} />}
    </>
  );
}

function EpisodeLine({ episode }: { episode: PlayEpisode }) {
  const t = useT();
  const { name, waiting } = useArabicEpisode({ name: episode.name ?? "" });
  return (
    <p className="text-body font-semibold text-white/70">
      {t("Season {s} · Episode {e}", { s: episode.imdbSeason ?? episode.season, e: episode.imdbEpisode ?? episode.episode })}
      {name && !waiting && (
        <>
          {" · "}
          <bdi data-no-translate>{name}</bdi>
        </>
      )}
    </p>
  );
}
