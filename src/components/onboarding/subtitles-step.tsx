import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { LanguagesPicker } from "@/views/settings/streaming-panel";
import { StepHeading } from "./step-heading";

export function SubtitlesStep() {
  const { settings, update } = useSettings();
  const t = useT();
  return (
    <div className="flex flex-col gap-8">
      <StepHeading about={t("Subtitles")} title={t("Pick your subtitle languages")}>
        {t(
          "When playback starts, Harbor finds and loads a subtitle in one of these languages automatically. The first available match wins, so put your main language first.",
        )}
      </StepHeading>
      <LanguagesPicker
        value={settings.preferredSubLangs}
        onChange={(langs) => update({ preferredSubLangs: langs })}
      />
    </div>
  );
}
