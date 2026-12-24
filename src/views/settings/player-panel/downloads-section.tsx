import { t } from "@/lib/i18n";
import { downloadDir } from "@tauri-apps/api/path";
import { open } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { FolderOpen, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { useSettings } from "@/lib/settings";
import { ToggleRow } from "@/views/settings/shared";

export function DownloadsSection() {
  const { settings, update } = useSettings();
  const [systemDefault, setSystemDefault] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    downloadDir()
      .then((d) => {
        if (!cancelled) setSystemDefault(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const current = settings.downloadDir || systemDefault;
  const isCustom = !!settings.downloadDir;

  const pickFolder = async () => {
    try {
      const picked = await open({
        directory: true,
        defaultPath: current || undefined,
      });
      if (typeof picked === "string") {
        update({ downloadDir: picked });
      }
    } catch {
      return;
    }
  };

  const resetToDefault = () => {
    update({ downloadDir: "" });
  };

  const revealCurrent = async () => {
    if (!current) return;
    try {
      await revealItemInDir(current);
    } catch {
      return;
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <ToggleRow
        label="Create folders for movies and shows"
        sub="Organize downloads into folders by movie or series name"
        value={settings.downloadCreateFolders}
        onChange={(v) => update({ downloadCreateFolders: v })}
      />
      <div className="flex items-center justify-between gap-3 rounded-xl bg-surface px-4 py-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-label font-semibold text-ink-muted">
            {isCustom ? t("Custom location") : t("System default")}
          </span>
          <span className="truncate font-mono text-body text-ink" title={current}>
            {current || t("Detecting...")}
          </span>
        </div>
        {current && (
          <button
            type="button"
            onClick={revealCurrent}
            className="btn btn-sm shrink-0"
          >
            <FolderOpen size={13} strokeWidth={2.2} />
            {t("Open")}
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={pickFolder}
          className="btn btn-primary"
        >
          {t("Choose folder")}
        </button>
        {isCustom && (
          <button
            type="button"
            onClick={resetToDefault}
            className="btn btn-sm"
          >
            <RotateCcw size={13} strokeWidth={2.2} />
            {t("Reset to default")}
          </button>
        )}
      </div>
    </div>
  );
}
