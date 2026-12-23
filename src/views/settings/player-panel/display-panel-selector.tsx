import { useSettings } from "@/lib/settings";
import { useT } from "@/lib/i18n";
import { Segmented, SettingRow } from "../shared";

export function DisplayPanelSelector() {
  const { settings, update } = useSettings();
  const t = useT();
  return (
    <SettingRow
      label={t("Display panel")}
      sub={t("Pick OLED for perfect-black panels to unlock shadow detail in tonemapped HDR.")}
    >
      <Segmented
        value={settings.playerDisplayPanel}
        onChange={(v) => update({ playerDisplayPanel: v })}
        options={[
          { value: "auto", label: "Auto" },
          { value: "oled", label: "OLED" },
          { value: "lcd", label: "LCD" },
        ]}
      />
    </SettingRow>
  );
}
