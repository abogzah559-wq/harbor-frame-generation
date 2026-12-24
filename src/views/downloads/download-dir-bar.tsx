import { downloadDir as systemDownloadDir } from "@tauri-apps/api/path";
import { open } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { FolderOpen, FolderTree, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { useSettings } from "@/lib/settings";
import { useT } from "@/lib/i18n";
import { RowIcon, ToggleRow } from "@/views/settings/shared";

export function DownloadDirBar() {
  const t = useT();
  const { settings, update } = useSettings();
  const [systemDefault, setSystemDefault] = useState("");

  useEffect(() => {
    let cancelled = false;
    systemDownloadDir()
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

  const pick = async () => {
    try {
      const picked = await open({ directory: true, defaultPath: current || undefined });
      if (typeof picked === "string") update({ downloadDir: picked });
    } catch {
      return;
    }
  };

  return (
    <div className="mb-6 grid gap-4 lg:grid-cols-2">
      <div className="flex items-center gap-3.5 rounded-xl bg-surface px-5 py-4">
        <RowIcon>
          <FolderOpen size={20} strokeWidth={2} />
        </RowIcon>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-label font-medium text-ink">
            {isCustom ? t("Saving to") : t("Saving to system default")}
          </span>
          <button
            type="button"
            onClick={() => current && void revealItemInDir(current)}
            title={current ? t("{path} (open folder)", { path: current }) : undefined}
            className="truncate text-start font-mono text-body text-ink-muted transition-colors hover:text-ink"
          >
            {current || t("Detecting...")}
          </button>
        </div>
        <button
          type="button"
          onClick={pick}
          className="btn btn-sm"
        >
          {t("Change")}
        </button>
        {isCustom && (
          <button
            type="button"
            onClick={() => update({ downloadDir: "" })}
            aria-label={t("Reset to default folder")}
            title={t("Reset to default")}
            className="btn btn-sm btn-icon btn-quiet"
          >
            <RotateCcw size={18} strokeWidth={2} />
          </button>
        )}
      </div>
      <ToggleRow
        label={t("Organize downloads into folders")}
        sub={t("Create a folder by movie or series name")}
        leading={
          <RowIcon on={settings.downloadCreateFolders}>
            <FolderTree size={20} strokeWidth={2} />
          </RowIcon>
        }
        value={settings.downloadCreateFolders}
        onChange={(v) => update({ downloadCreateFolders: v })}
      />
    </div>
  );
}
