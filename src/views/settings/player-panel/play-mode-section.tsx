import { useSettings } from "@/lib/settings";
import { useT } from "@/lib/i18n";
import { ChoiceRow, Segmented, SettingRow, ToggleRow } from "../shared";

export function PlayModePanel() {
  const { settings, update } = useSettings();
  const t = useT();

  const mode = settings.seasonSourceLock ? "season" : settings.instantPlay ? "instant" : "manual";
  const selectMode = (id: "instant" | "manual" | "season") => {
    if (id === "season") update({ seasonSourceLock: true });
    else update({ instantPlay: id === "instant", seasonSourceLock: false });
  };

  const choices: Array<{
    id: "instant" | "manual" | "season";
    label: string;
    sub: string;
    recommended?: boolean;
  }> = [
    {
      id: "instant",
      label: t("Instant"),
      sub: t("Hitting Play jumps straight into playback with the best stream Harbor finds."),
      recommended: true,
    },
    {
      id: "manual",
      label: t("Manual picker"),
      sub: t("Hitting Play opens the source list so you can choose quality, debrid, and audio yourself."),
    },
    {
      id: "season",
      label: t("Lock to season server"),
      sub: t("Pick a source once and Harbor keeps playing the rest of that season from the same release, no re-picking. Works best with a debrid season pack. Skipped for anime."),
    },
  ];

  return (
    <div className="flex flex-col gap-2.5">
      {choices.map((c) => (
        <ChoiceRow
          key={c.id}
          label={c.label}
          sub={c.sub}
          badge={c.recommended ? t("Recommended") : undefined}
          selected={mode === c.id}
          onSelect={() => selectMode(c.id)}
        />
      ))}
      <ToggleRow
        id="set-remember-last-stream"
        label={t("Remember last stream")}
        sub={t("When you resume something you were watching, replay the exact stream you last used (same addon and source) instead of opening the picker again. Turn off to always choose fresh.")}
        value={settings.rememberLastStream}
        onChange={(v) => update({ rememberLastStream: v })}
      />
      <ToggleRow
        label={t("Ask to resume or start over")}
        sub={t("When you hit Play on something you've partly watched, show a prompt to resume from where you left off or start over. Also covers items synced from Stremio or Trakt.")}
        value={settings.resumePrompt}
        onChange={(v) => update({ resumePrompt: v })}
      />
      <ToggleRow
        label={t("Resume where you left off")}
        sub={t("Pick up partly-watched episodes and movies at your saved spot. Anything watched past 80% always restarts. Turn this off to always start from the beginning, handy if you rewatch shows.")}
        value={settings.resumePlayback}
        onChange={(v) => update({ resumePlayback: v })}
      />
      <ToggleRow
        label={t("Keep same source on next episode")}
        sub={t("When auto-playing the next episode, keep the same release/source you were just watching instead of Harbor's top-ranked stream. Falls back to the best stream if that source isn't available.")}
        value={settings.keepSourceNextEpisode}
        onChange={(v) => update({ keepSourceNextEpisode: v })}
      />
      <ToggleRow
        label={t("Stay in fullscreen after closing the player")}
        sub={t("When you exit playback, keep the window fullscreen instead of dropping back to a window. Turn off to leave fullscreen automatically whenever the player closes.")}
        value={settings.keepFullscreenOnExit}
        onChange={(v) => update({ keepFullscreenOnExit: v })}
      />
      <ToggleRow
        label={t("Restore window position after fullscreen")}
        sub={t("When you exit fullscreen, return the window to exactly where it was. Turn off to center it on screen instead.")}
        value={settings.fullscreenRestorePosition}
        onChange={(v) => update({ fullscreenRestorePosition: v })}
      />
      <ToggleRow
        label={t("Volume pop-up while watching")}
        sub={t("Show a quick volume overlay when you change volume with the player controls hidden, so keyboard and scroll wheel changes are always visible.")}
        value={settings.playerVolumeHud}
        onChange={(v) => update({ playerVolumeHud: v })}
      />
      {settings.playerVolumeHud && (
        <SettingRow label={t("Pop-up position")} sub={t("Where the volume overlay appears on the video.")}>
          <Segmented
            value={settings.playerVolumeHudPosition}
            onChange={(v) => update({ playerVolumeHudPosition: v })}
            options={[
              { value: "center", label: "Center" },
              { value: "top", label: "Top" },
              { value: "top-left", label: "Top left" },
              { value: "top-right", label: "Top right" },
            ]}
          />
        </SettingRow>
      )}
    </div>
  );
}