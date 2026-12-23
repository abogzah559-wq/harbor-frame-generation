import { PanelTop } from "lucide-react";
import { useSettings } from "@/lib/settings";
import { pickedFont, type ThemeSettings } from "@/lib/theme";
import { useT } from "@/lib/i18n";
import { RowIcon, Section, ToggleRow } from "./shared";
import { SeekBarPanel } from "./player-panel";
import { BackgroundPicker } from "./theme-panel/background-picker";
import { ColorThemeBody } from "./theme-panel/color-theme-body";
import { CustomThemesSection } from "./theme-panel/custom-themes-section";
import { DisplaySection } from "./theme-panel/display-section";
import { FontGrid } from "./theme-panel/font-grid";

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export function ThemePanel() {
  const t = useT();
  const { settings, update } = useSettings();
  const theme = settings.theme;

  const setTheme = (patch: Partial<ThemeSettings>) => {
    update({ theme: { ...theme, ...patch } });
  };

  return (
    <>
      <Section
        title={t("Theme")}
        subtitle={t("Pick a look. Every color and surface updates instantly.")}
      >
        <ColorThemeBody
          activePreset={theme.preset}
          fontPair={theme.fontPair}
          customColors={theme.customColors}
          onSelect={(id) => setTheme({ preset: id })}
          onSaveCustom={(c) => setTheme({ preset: "custom", customColors: c })}
          onClearCustom={() =>
            setTheme({
              customColors: null,
              preset: theme.preset === "custom" ? "cool-grey" : theme.preset,
            })
          }
        />
      </Section>

      <Section
        title={t("Background image")}
        subtitle={t("Drop a wallpaper behind the app. The dim slider keeps text readable.")}
      >
        <BackgroundPicker
          imageData={theme.backgroundImage}
          dim={theme.backgroundDim}
          onImageChange={(d) => setTheme({ backgroundImage: d })}
          onDimChange={(d) => setTheme({ backgroundDim: d })}
        />
      </Section>

      <Section
        title={t("Typography")}
        subtitle={t("Pick a display and body pairing, or upload your own font to use across Harbor.")}
      >
        <FontGrid
          pairValue={pickedFont(theme) ?? "thmanyah"}
          customValue={theme.customFontId ?? null}
          onPickPair={(f) => setTheme({ fontPair: f, fontPicked: true, customFontId: null })}
          onPickCustom={(id) => setTheme({ customFontId: id })}
        />
        <ToggleRow
          label={t("Drawn-out titles")}
          sub={t("Lengthens a letter in page, row and button titles, the way Thmanyah writes them. Only with the Thmanyah font.")}
          value={settings.titleKashida}
          onChange={(v) => update({ titleKashida: v })}
        />
      </Section>

      <Section
        title={t("Your themes")}
        subtitle={t("Make your own in the Theme Studio, or import one a friend shared.")}
      >
        <CustomThemesSection />
      </Section>

      <DisplaySection />

      <Section
        title={t("Seek bar")}
        subtitle={t("Style the timeline at the bottom of the player. Swap the dot for a sticker, change the bar height, recolor it. Settings live-preview right here.")}
      >
        <SeekBarPanel />
      </Section>

      {isTauri && (
        <Section
          title={t("Window title bar")}
          subtitle={t("Use your operating system's native title bar and window buttons instead of Harbor's built-in ones. Handy if the in-app buttons ever feel out of reach, like during playback.")}
        >
          <NativeTitleBarRow />
        </Section>
      )}
    </>
  );
}

function NativeTitleBarRow() {
  const t = useT();
  const { settings, update } = useSettings();
  const on = settings.useNativeTitleBar;
  return (
    <ToggleRow
      label={t("Use the native window title bar")}
      sub={t("Show your operating system's own title bar with its minimize, maximize, and close buttons. They stay reachable everywhere, including while a video is playing. Turn this off to use Harbor's built-in window buttons.")}
      leading={
        <RowIcon on={on}>
          <PanelTop size={18} strokeWidth={2.2} />
        </RowIcon>
      }
      value={on}
      onChange={(v) => update({ useNativeTitleBar: v })}
    />
  );
}
