import type { CastMember } from "./types";
import { profileUrl } from "./utils";
import { FitText } from "@/components/fit-text";
import { PictureImg } from "@/components/picture";
import { t } from "@/lib/i18n";

export function CastChip({ member, onClick }: { member: CastMember; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t("Open {name}", { name: member.name })}
      className="group/chip flex w-[calc((100%-24px)/4)] flex-shrink-0 flex-col items-center gap-1.5"
      style={{ scrollSnapAlign: "start" }}
    >
      <div className="h-12 w-12 overflow-hidden rounded-full border border-edge-soft bg-elevated/55 transition-all duration-200 group-hover/chip:border-ink group-hover/chip:ring-2 group-hover/chip:ring-ink/30">
        {member.profilePath ? (
          <PictureImg src={profileUrl(member.profilePath)} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-body font-medium text-ink-subtle">
            {member.name.slice(0, 1)}
          </div>
        )}
      </div>
      <FitText lines={2} data-no-translate className="w-full text-center text-caption leading-[1.35] text-ink">
        {member.name}
      </FitText>
    </button>
  );
}
