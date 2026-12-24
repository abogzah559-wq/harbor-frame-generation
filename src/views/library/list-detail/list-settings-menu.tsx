import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { deleteList, renameList, type CustomList } from "@/lib/custom-lists";
import { useT } from "@/lib/i18n";
import { AnchoredMenu } from "@/components/anchored-menu";
import { emitListToast } from "@/components/lists/list-toast";
import { useEscape } from "@/lib/use-escape";

export function ListSettingsMenu({
  list,
  onDeleted,
}: {
  list: CustomList;
  onDeleted: () => void;
}) {
  const t = useT();
  const anchorRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        aria-label={t("List settings")}
        onClick={() => setOpen((v) => !v)}
        className="btn btn-icon btn-glass"
      >
        <MoreHorizontal size={18} strokeWidth={2} />
      </button>

      <AnchoredMenu anchorRef={anchorRef} open={open} onClose={() => setOpen(false)} width={200}>
        <div className="animate-popover-in overflow-hidden rounded-xl border border-edge-soft bg-elevated p-1 shadow-[0_18px_50px_-15px_rgba(0,0,0,0.6)]">
          <MenuItem
            icon={<Pencil size={14} strokeWidth={2} />}
            label={t("Rename list")}
            onClick={() => {
              setOpen(false);
              setRenaming(true);
            }}
          />
          <MenuItem
            icon={<Trash2 size={14} strokeWidth={2} />}
            label={t("Delete list")}
            danger
            onClick={() => {
              setOpen(false);
              setConfirming(true);
            }}
          />
        </div>
      </AnchoredMenu>

      {renaming && (
        <RenameModal
          initial={list.name}
          onClose={() => setRenaming(false)}
          onSubmit={(name) => {
            renameList(list.id, name);
            emitListToast(t("List renamed"));
            setRenaming(false);
          }}
        />
      )}

      {confirming && (
        <ConfirmDelete
          name={list.name}
          onClose={() => setConfirming(false)}
          onConfirm={() => {
            deleteList(list.id);
            emitListToast(t('Deleted "{name}"', { name: list.name }));
            setConfirming(false);
            onDeleted();
          }}
        />
      )}
    </>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-start text-label transition-colors hover:bg-raised ${
        danger ? "text-danger" : "text-ink"
      }`}
    >
      <span className={danger ? "text-danger" : "text-ink-muted"}>{icon}</span>
      {label}
    </button>
  );
}

function RenameModal({
  initial,
  onClose,
  onSubmit,
}: {
  initial: string;
  onClose: () => void;
  onSubmit: (name: string) => void;
}) {
  const t = useT();
  const [name, setName] = useState(initial);

  useEscape(true, onClose);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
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
        <h2 className="font-display text-title font-medium tracking-tight text-ink">
          {t("Rename list")}
        </h2>
        <input
          value={name}
          autoFocus
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          spellCheck={false}
          className="h-11 w-full rounded-xl border border-edge bg-canvas px-3.5 text-label text-ink outline-none transition-colors placeholder:text-ink-subtle focus:border-ink"
        />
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
            disabled={!name.trim()}
            className="btn"
          >
            {t("Save")}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}

function ConfirmDelete({
  name,
  onClose,
  onConfirm,
}: {
  name: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const t = useT();

  useEscape(true, onClose);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="animate-fade-in fixed inset-0 z-[230] flex items-center justify-center bg-canvas/80"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in flex w-[min(92vw,380px)] flex-col gap-4 rounded-2xl border border-edge-soft bg-elevated p-7 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)]"
      >
        <div className="flex flex-col gap-1.5">
          <h2 className="font-display text-title font-medium tracking-tight text-ink">
            {t("Delete this list?")}
          </h2>
          <p className="text-label leading-snug text-ink-muted">
            {t('"{name}" and everything in it will be removed. This cannot be undone.', { name })}
          </p>
        </div>
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="btn btn-quiet"
          >
            {t("Keep it")}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex h-11 items-center rounded-xl border border-danger/45 bg-danger/15 px-5 text-label font-semibold text-danger transition-colors hover:bg-danger/22"
          >
            {t("Delete")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
