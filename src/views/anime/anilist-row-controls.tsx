import { Check } from "lucide-react";
import anilistIcon from "@/assets/anilist.png";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";

const ROWS = [
  { key: "yourLists", label: "Your lists" },
  { key: "trending", label: "Trending" },
  { key: "top100", label: "Top 100" },
] as const;

export function AnilistRowControls() {
  const t = useT();
  const { settings, update } = useSettings();
  const hidden = settings.animeAnilistRowsHidden;
  const toggle = (key: string) => {
    const next = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key];
    update({ animeAnilistRowsHidden: next });
  };
  return (
    <div className="flex items-center gap-2">
      <span className="me-1 flex items-center gap-1.5 text-label font-medium text-ink-muted">
        <img src={anilistIcon} alt="" className="h-[15px] w-[15px] rounded-[3px]" />
        {t("AniList rows")}
      </span>
      {ROWS.map((r) => {
        const on = !hidden.includes(r.key);
        return (
          <button
            key={r.key}
            type="button"
            onClick={() => toggle(r.key)}
            aria-pressed={on}
            className={`flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-label font-medium transition-colors ${
              on
                ? "border-transparent bg-raised text-ink"
                : "border-edge text-ink-muted hover:text-ink"
            }`}
          >
            {on && <Check size={14} className="text-accent" />}
            {t(r.label)}
          </button>
        );
      })}
    </div>
  );
}
