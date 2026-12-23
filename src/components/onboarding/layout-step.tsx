import { HomeLayoutPicker } from "@/components/home-layout-picker";
import { useT } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { StepHeading } from "./step-heading";

export function LayoutStep() {
  const { settings, update } = useSettings();
  const t = useT();
  return (
    <div className="flex flex-col gap-8">
      <StepHeading about={t("Home")} title={t("Pick a home layout")}>
        {t("You can switch later in Settings under Library & metadata.")}
      </StepHeading>
      <HomeLayoutPicker value={settings.homeMode} onChange={(homeMode) => update({ homeMode })} />
    </div>
  );
}
