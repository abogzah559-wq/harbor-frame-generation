import { FitText } from "@/components/fit-text";
import { t } from "@/lib/i18n";
import { Link2, Play } from "lucide-react";
import { useMemo } from "react";
import { directUrlNotWebReady } from "@/lib/torrent/magnet";
import { useView, type PlayerSrc } from "@/lib/view";

export function UrlCard({ raw, onClose }: { raw: string; onClose: () => void }) {
  const { openPlayer } = useView();
  const url = raw.trim();
  const title = useMemo(() => fileTitle(url), [url]);

  const onPlay = () => {
    const src: PlayerSrc = {
      meta: { id: `url:${url}`, type: "movie", name: title },
      url,
      title,
      notWebReady: directUrlNotWebReady(url),
    };
    onClose();
    openPlayer(src);
  };

  return (
    <div className="flex items-center gap-4 rounded-xl border border-accent/40 bg-accent/10 px-5 py-4">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent/20 text-accent">
        <Link2 size={22} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-caption font-semibold text-accent">{t("Direct link")}</span>
        <FitText lines={2} data-no-translate className="text-field font-semibold text-ink">{title}</FitText>
        <span className="truncate text-body text-ink-subtle">{url}</span>
      </div>
      <button
        type="button"
        onClick={onPlay}
        className="btn btn-primary"
      >
        <Play size={18} fill="currentColor" />
        {t("Play")}
      </button>
    </div>
  );
}

function fileTitle(url: string): string {
  try {
    const path = new URL(url).pathname;
    const base = path.split("/").filter(Boolean).pop();
    if (!base) return "Direct stream";
    return decodeURIComponent(base);
  } catch {
    return "Direct stream";
  }
}
