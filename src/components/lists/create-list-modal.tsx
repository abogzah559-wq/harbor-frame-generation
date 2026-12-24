import { useState } from "react";
import { createPortal } from "react-dom";
import { createList, MAX_LISTS, useCustomLists } from "@/lib/custom-lists";
import { useT } from "@/lib/i18n";
import { emitListToast } from "./list-toast";
import { useEscape } from "@/lib/use-escape";

export function CreateListModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated?: (id: string) => void;
}) {
  const t = useT();
  const lists = useCustomLists();
  const [name, setName] = useState("");
  const atMax = lists.length >= MAX_LISTS;

  useEscape(true, onClose);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || atMax) return;
    const id = createList(trimmed);
    if (!id) return;
    emitListToast(t('Created "{name}"', { name: trimmed }));
    onCreated?.(id);
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="animate-fade-in fixed inset-0 z-[230] flex items-center justify-center bg-canvas/80"
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        className="animate-modal-in flex w-[min(92vw,380px)] flex-col gap-5 rounded-2xl border border-edge-soft bg-elevated p-7 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)]"
      >
        <div className="flex flex-col gap-1.5">
          <h2 className="font-display text-title font-medium tracking-tight text-ink">
            {t("New list")}
          </h2>
          <p className="text-label leading-snug text-ink-muted">
            {t("Group the movies and shows you want to keep close.")}
          </p>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-caption font-medium text-ink-subtle">
            {t("List name")}
          </span>
          <input
            value={name}
            autoFocus
            maxLength={60}
            disabled={atMax}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("Weekend watchlist")}
            spellCheck={false}
            className="h-11 w-full rounded-xl border border-edge bg-canvas px-3.5 text-label text-ink outline-none transition-colors placeholder:text-ink-subtle focus:border-ink disabled:opacity-50"
          />
        </label>

        {atMax && (
          <p className="rounded-lg bg-danger/12 px-3 py-2 text-body text-danger">
            {t("You have reached {max} lists. Remove one to make room.", { max: MAX_LISTS })}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="btn btn-quiet"
          >
            {t("Cancel")}
          </button>
          <button
            type="submit"
            disabled={!name.trim() || atMax}
            className="btn"
          >
            {t("Create")}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
