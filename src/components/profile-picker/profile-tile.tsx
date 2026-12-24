import { Lock, Pencil } from "lucide-react";
import { CatAvatar } from "@/components/icons/cat-avatar";
import { useT } from "@/lib/i18n";
import { type Profile } from "@/lib/profiles";

export function ProfileTile({
  profile,
  onSelect,
  onEdit,
  size = "lg",
}: {
  profile: Profile;
  onSelect: () => void;
  onEdit?: () => void;
  size?: "sm" | "md" | "lg";
}) {
  const t = useT();
  const px = size === "lg" ? 96 : size === "md" ? 64 : 48;
  const ring = size === "lg" ? "ring-[3px]" : "ring-2";
  const fontName =
    size === "lg" ? "text-label" : size === "md" ? "text-body" : "text-caption";

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onSelect}
        className="flex cursor-pointer flex-col items-center gap-2 rounded-xl outline-none"
        aria-label={t("Switch to {name}", { name: profile.name })}
      >
        <span className="relative">
          <span
            className={`relative flex items-center justify-center overflow-hidden rounded-full bg-elevated ${ring} transition-all duration-200 group-hover:scale-[1.04] group-has-[:focus-visible]:outline-2 group-has-[:focus-visible]:outline-offset-[6px] group-has-[:focus-visible]:outline-accent`}
            style={{ width: px, height: px, boxShadow: `0 0 0 3px ${profile.color}` }}
          >
            {profile.avatar ? (
              <img
                src={profile.avatar}
                alt=""
                className="h-full w-full object-cover"
                draggable={false}
              />
            ) : (
              <CatAvatar className="h-full w-full" />
            )}
          </span>
          {profile.passwordHash && (
            <span
              aria-label={t("chrome.locked")}
              className="absolute -bottom-1 -end-1 flex h-7 w-7 items-center justify-center rounded-full bg-canvas text-ink shadow-md ring-1 ring-edge"
            >
              <Lock size={12} strokeWidth={2.4} />
            </span>
          )}
        </span>
        <span className="flex flex-col items-center gap-0.5">
          <span data-no-translate className={`font-medium text-ink ${fontName}`}>{profile.name}</span>
          {(profile.isPrimary || profile.kid) && size !== "sm" && (
            <span className="text-caption font-bold" style={{ color: profile.color }}>
              {profile.kid ? t("Kids") : t("profile.primary")}
            </span>
          )}
        </span>
      </button>
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          aria-label={t("Edit {name}", { name: profile.name })}
          style={{ insetInlineStart: `calc(50% + ${px / 2 - 24}px)` }}
          className="absolute -top-1 flex h-7 w-7 items-center justify-center rounded-full bg-canvas/95 text-ink opacity-0 ring-1 ring-edge transition-opacity duration-150 group-hover:opacity-100 hover:bg-elevated focus-visible:opacity-100"
        >
          <Pencil size={12} strokeWidth={2.4} />
        </button>
      )}
    </div>
  );
}
