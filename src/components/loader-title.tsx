import { FitText } from "@/components/fit-text";
import { Kashida } from "@/components/kashida";
import { useArabicLogo } from "@/lib/arabic-logo";
import { useArabicMeta } from "@/lib/arabic-meta";
import type { Meta } from "@/lib/cinemeta";
import { usePicture } from "@/lib/image-cache/use-picture";

/** The title in the middle of a waiting screen: its Arabic logo or its name. */
export function LoaderTitle({ meta }: { meta: Meta }) {
  const { name } = useArabicMeta(meta);
  const logo = useArabicLogo(meta);
  const { shown, onBroken } = usePicture([logo], { owner: logo ?? "", urgent: true });
  return shown ? (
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
  );
}
