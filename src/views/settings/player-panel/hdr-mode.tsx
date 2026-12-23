import { boostSupported } from "@/lib/boost";
import { useSettings } from "@/lib/settings";
import { isWindowsDesktop } from "@/lib/platform";
import { useT } from "@/lib/i18n";
import { rtxConflict } from "../conflicts";
import { ChoiceRow, ToggleRow } from "../shared";
import { DisplayPanelSelector } from "./display-panel-selector";

type HdrMode = "sdr" | "hdrWindow" | "hdrEmbedded";

const MODE_FLAGS: Record<
  HdrMode,
  { playerHdrToSdr: boolean; playerHdrOpaqueWindow: boolean; playerHdrStage: "auto" | "off" | "always" }
> = {
  sdr: { playerHdrToSdr: true, playerHdrOpaqueWindow: false, playerHdrStage: "off" },
  hdrWindow: { playerHdrToSdr: false, playerHdrOpaqueWindow: true, playerHdrStage: "off" },
  hdrEmbedded: { playerHdrToSdr: false, playerHdrOpaqueWindow: false, playerHdrStage: "auto" },
};

function deriveMode(s: {
  playerHdrToSdr: boolean;
  playerHdrOpaqueWindow: boolean;
}): HdrMode {
  if (s.playerHdrOpaqueWindow) return "hdrWindow";
  if (s.playerHdrToSdr) return "sdr";
  return "hdrEmbedded";
}

export function HdrModePicker() {
  const { settings, update } = useSettings();
  const t = useT();
  const current = deriveMode(settings);
  const rtx = rtxConflict(settings, boostSupported());

  const options: Array<{
    id: HdrMode;
    label: string;
    sub: string;
    recommended?: boolean;
    experimental?: boolean;
  }> = [
    {
      id: "sdr",
      label: t("Tonemap to SDR"),
      sub: t("Maps HDR down to SDR with bt.2446a. Works on any display. Pick this if HDR looks washed-out or grey."),
      recommended: true,
    },
    {
      id: "hdrWindow",
      label: t("True HDR, separate window"),
      sub: t("Plays HDR in its own window so Windows shows real HDR and the SDR brightness slider stops dimming it. The most reliable way to get true HDR."),
    },
    {
      id: "hdrEmbedded",
      label: t("True HDR, embedded"),
      sub: t("Keeps HDR inside Harbor with the controls floating above the video. Subtitles render on the video. If the control bar does not appear, press Esc or use separate window."),
      experimental: true,
    },
  ];

  return (
    <div className="flex flex-col gap-2.5 pt-3">
      <span className="text-label font-semibold text-ink-muted">
        {t("HDR")}
      </span>
      <div className="flex flex-col gap-2.5">
        {options.map((o) => (
          <ChoiceRow
            key={o.id}
            label={o.label}
            sub={o.sub}
            badge={o.recommended ? t("Recommended") : o.experimental ? t("Experimental") : undefined}
            badgeTone={o.recommended ? "accent" : "plain"}
            selected={current === o.id}
            onSelect={() => update(MODE_FLAGS[o.id])}
          />
        ))}
      </div>
      <DisplayPanelSelector />
      {isWindowsDesktop() && (
        <ToggleRow
          label={t("RTX Video HDR")}
          badge={t("Nvidia only")}
          sub={t("Upconverts SDR video to HDR on an Nvidia RTX GPU (turn on RTX Video HDR in the Nvidia app; needs GPU decode). Experimental. Off if you use SVP.")}
          lockReason={rtx.lock && t(rtx.lock)}
          note={settings.playerRtxHdr && rtx.note ? t(rtx.note) : undefined}
          value={settings.playerRtxHdr}
          onChange={(v) => update({ playerRtxHdr: v })}
        />
      )}
    </div>
  );
}
