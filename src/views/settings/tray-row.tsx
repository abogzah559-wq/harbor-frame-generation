import { Minimize2 } from "lucide-react";
import { useSettings } from "@/lib/settings";
import { useT } from "@/lib/i18n";
import { RowIcon, ToggleRow } from "./shared";

export function TrayRow() {
  const t = useT();
  const { settings, update } = useSettings();
  const on = settings.closeToTray;
  return (
    <div className="flex flex-col gap-2.5">
      <ToggleRow
        label={t("Close to the system tray")}
        sub={t("Closing the window tucks Harbor into the tray instead of quitting, so it reopens instantly. Right-click the tray icon for quick controls, or pick Quit to exit fully.")}
        leading={
          <RowIcon on={on}>
            <Minimize2 size={18} strokeWidth={2.2} />
          </RowIcon>
        }
        value={on}
        onChange={(v) => update({ closeToTray: v })}
      />
      <div className="flex flex-col gap-2.5 ps-4">
        <ToggleRow
          label={t("Always on top")}
          sub={t("Keep the Harbor window above other windows.")}
          value={settings.trayAlwaysOnTop}
          onChange={(v) => update({ trayAlwaysOnTop: v })}
        />
        <ToggleRow
          label={t("Pause when minimized")}
          sub={t("Stop playback when you minimize Harbor or send it to the tray.")}
          value={settings.pauseMinimized}
          onChange={(v) => update({ pauseMinimized: v })}
        />
        <ToggleRow
          label={t("Pause when unfocused")}
          sub={t("Stop playback whenever another window takes focus.")}
          value={settings.pauseUnfocused}
          onChange={(v) => update({ pauseUnfocused: v })}
        />
      </div>
    </div>
  );
}
