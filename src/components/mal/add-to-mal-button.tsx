import { Check, ChevronDown, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import malLogo from "@/assets/mal.png";
import { AnchoredMenu } from "@/components/anchored-menu";
import {
  deleteListEntry,
  fetchListEntry,
  resolveMalMediaId,
  saveListEntry,
} from "@/lib/mal/mutations";
import { useMal } from "@/lib/mal/provider";
import type { MalListStatus } from "@/lib/mal/types";
import { useT } from "@/lib/i18n";

export const STATUS_LABELS: Record<MalListStatus, string> = {
  watching: "Watching",
  plan_to_watch: "Plan to Watch",
  completed: "Completed",
  on_hold: "On Hold",
  dropped: "Dropped",
};

export const STATUS_ORDER: MalListStatus[] = [
  "watching",
  "plan_to_watch",
  "completed",
  "on_hold",
  "dropped",
];

export function AddToMalButton({ harborId, title }: { harborId: string; title: string }) {
  const t = useT();
  const { isConnected } = useMal();
  const [malId, setMalId] = useState<number | null>(null);
  const [status, setStatus] = useState<MalListStatus | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isConnected) return;
    let cancelled = false;
    setReady(false);
    (async () => {
      const id = await resolveMalMediaId(harborId);
      if (cancelled) return;
      if (id == null) {
        setMalId(null);
        setReady(true);
        return;
      }
      setMalId(id);
      const info = await fetchListEntry(id).catch(() => null);
      if (cancelled) return;
      setStatus(info?.entry?.status ?? null);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [harborId, isConnected]);

  if (!isConnected || !ready || malId == null) return null;

  const setTo = async (next: MalListStatus) => {
    setBusy(true);
    const prev = status;
    setStatus(next);
    setMenuOpen(false);
    try {
      const saved = await saveListEntry({ malId, status: next });
      setStatus(saved.status);
    } catch {
      setStatus(prev);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    const prevStatus = status;
    setStatus(null);
    setMenuOpen(false);
    try {
      await deleteListEntry(malId);
    } catch {
      setStatus(prevStatus);
    } finally {
      setBusy(false);
    }
  };

  if (status == null) {
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => void setTo("plan_to_watch")}
        title={t("Add {title} to MyAnimeList", { title })}
        className="btn btn-lg btn-glass"
      >
        <img src={malLogo} alt="" className="h-[18px] w-[18px] rounded-[4px] object-contain" />
        <Plus size={16} strokeWidth={2.2} className="-ms-1" />
        {t("Add to MAL")}
      </button>
    );
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        disabled={busy}
        onClick={() => setMenuOpen((v) => !v)}
        className="btn btn-lg btn-glass"
      >
        <img src={malLogo} alt="" className="h-[18px] w-[18px] rounded-[4px] object-contain" />
        {t(STATUS_LABELS[status])}
        <ChevronDown
          size={16}
          className={`text-ink-muted transition-transform ${menuOpen ? "rotate-180" : ""}`}
        />
      </button>
      <AnchoredMenu anchorRef={btnRef} open={menuOpen} onClose={() => setMenuOpen(false)} width={224}>
        <div className="overflow-hidden rounded-xl border border-edge bg-raised py-1.5 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.7)]">
          {STATUS_ORDER.map((s) => (
            <button
              key={s}
              type="button"
              aria-current={s === status}
              onClick={() => void setTo(s)}
              className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-start text-label transition-colors ${
                s === status ? "text-ink" : "text-ink-muted hover:bg-elevated/60 hover:text-ink"
              }`}
            >
              {t(STATUS_LABELS[s])}
              {s === status && <Check size={15} className="text-ink" />}
            </button>
          ))}
          <div className="my-1 h-px bg-edge-soft" />
          <button
            type="button"
            onClick={() => void remove()}
            className="flex w-full items-center gap-2.5 px-4 py-2.5 text-start text-label text-ink-muted transition-colors hover:bg-danger/15 hover:text-danger"
          >
            <Trash2 size={14} />
            {t("Remove from list")}
          </button>
        </div>
      </AnchoredMenu>
    </>
  );
}
