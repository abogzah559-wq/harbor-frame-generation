import { Radio } from "lucide-react";
import { useState } from "react";
import type { Meta } from "@/lib/cinemeta";
import type { ScoredStream } from "@/lib/streams/types";
import { t } from "@/lib/i18n";
import type { PlayEpisode } from "@/lib/view";
import { PickerDialog } from "./picker-dialog";
import { StreamFacts, StreamQuality } from "./stream-facts";

export function P2pConfirmModal({
  meta,
  episode,
  stream,
  onConfirm,
  onCancel,
}: {
  meta: Meta;
  episode?: PlayEpisode;
  stream: ScoredStream;
  onConfirm: (remember: boolean) => void;
  onCancel: () => void;
}) {
  const [remember, setRemember] = useState(false);
  const title = stream.parsedTitle || stream.title || stream.name || t("This source");
  return (
    <PickerDialog
      meta={meta}
      episode={episode}
      title={t("Stream this via peer-to-peer?")}
      text={t("This source isn't cached on your debrid, so Harbor would pull it directly from peers. It can take a moment to start and may buffer on low-seed torrents.")}
      onClose={onCancel}
      actions={
        <>
          <button type="button" onClick={() => onConfirm(remember)} className="btn btn-primary">
            <Radio size={16} />
            {t("Stream via P2P")}
          </button>
          <button type="button" onClick={onCancel} className="btn btn-glass">
            {t("Back to sources")}
          </button>
        </>
      }
    >
      <div className="flex max-w-full flex-col items-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] px-5 py-3.5">
        <span data-no-translate className="own-direction max-w-full break-words text-label text-white/90">{title}</span>
        <StreamQuality stream={stream} className="text-label" />
        <StreamFacts stream={stream} className="justify-center" />
      </div>
      <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-label text-white/75 transition-colors hover:text-white">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 accent-accent" />
        {t("Auto-play peer-to-peer sources from now on")}
      </label>
    </PickerDialog>
  );
}
