import { isWindowsDesktop } from "@/lib/platform";
import { useSettings } from "@/lib/settings";
import { useT } from "@/lib/i18n";
import { ChoiceRow, ToggleRow } from "../shared";
import { BandwidthInput } from "./bandwidth-section";
import { DesktopOnlyBlock } from "./internals";
import { HdrModePicker } from "./hdr-mode";
import { DisplayPanelSelector } from "./display-panel-selector";

export function PlayerEnginePanel() {
  const { settings, update } = useSettings();
  const t = useT();

  const choices: Array<{
    id: "auto" | "html5" | "mpv";
    label: string;
    sub: string;
    recommended?: boolean;
  }> = [
    {
      id: "auto",
      label: t("Auto"),
      sub: t("mpv on the desktop app, HTML5 in the browser. The right engine without thinking about it."),
      recommended: true,
    },
    {
      id: "html5",
      label: "HTML5",
      sub: t("Native webview playback. Smooth and integrated, but limited codec coverage."),
    },
    {
      id: "mpv",
      label: "mpv",
      sub: t("Bundled with Harbor. Plays anything you throw at it."),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <DesktopOnlyBlock>
        <div className="flex flex-col gap-2.5">
          {choices.map((c) => (
            <ChoiceRow
              key={c.id}
              label={c.label}
              sub={c.sub}
              badge={c.recommended ? t("Recommended") : undefined}
              selected={settings.playerEngine === c.id}
              onSelect={() => update({ playerEngine: c.id })}
            />
          ))}
        </div>
      </DesktopOnlyBlock>

      <DesktopOnlyBlock>
        <div className="flex flex-col gap-2">
          <ToggleRow
            label={t("Embed mpv inside Harbor window")}
            sub={t("Renders mpv inline so playback lives in Harbor itself. Disable to open it in a separate window instead.")}
            value={settings.playerMpvEmbed}
            onChange={(v) => update({ playerMpvEmbed: v })}
          />
          {isWindowsDesktop() ? (
            <HdrModePicker />
          ) : (
            <>
              <ToggleRow
                label={t("HDR-to-SDR tonemapping")}
                sub={t("Maps HDR sources to SDR using bt.2446a. Recommended on SDR displays.")}
                value={settings.playerHdrToSdr}
                onChange={(v) => update({ playerHdrToSdr: v })}
              />
              <DisplayPanelSelector />
            </>
          )}
          {isWindowsDesktop() && (
            <ToggleRow
              label={t("Line-free video mode")}
              sub={t("Forces a compatibility present mode that removes a thin bright line some monitors show at the screen edge. Side effects: 4K playback can drop to a slideshow and HDR content looks dimmer (this mode bypasses the HDR display path). Leave OFF unless you see that line. Restart playback to apply.")}
              value={settings.playerD3d11Flip}
              onChange={(v) => update({ playerD3d11Flip: v })}
            />
          )}
          <ToggleRow
            label={t("Convert for the TV when casting (recommended)")}
            sub={t("When your TV can't play the picture or sound format, Harbor converts it on the fly. Off always sends the original file: only for receivers that play everything, such as HEVC and DTS.")}
            value={settings.castAlwaysTranscode}
            onChange={(v) => update({ castAlwaysTranscode: v })}
          />
        </div>
      </DesktopOnlyBlock>

      <DesktopOnlyBlock>
        <BandwidthInput />
      </DesktopOnlyBlock>

    </div>
  );
}
