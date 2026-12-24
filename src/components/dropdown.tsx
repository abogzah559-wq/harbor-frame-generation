import { t } from "@/lib/i18n";
import { Check, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { firstEnabled, lastEnabled, moveActive, placeList, typeAhead, type Placement } from "./dropdown-keys";
import { FitText } from "@/components/fit-text";

export type DropdownOption = {
  value: string;
  label: string;
  /** Second line under the label. */
  hint?: string;
  icon?: ReactNode;
  disabled?: boolean;
};

const MAX_LIST = 360;
const PAGE = 8;

/**
 * The app's drop-down list, in place of the native `<select>`.
 *
 * Keyboard: Enter, Space or Alt+Down open it; arrows, Page Up/Down, Home, End
 * and typing move; Enter, Space or Tab pick; Escape closes without a change.
 * Focus stays on the field, screen readers follow `aria-activedescendant`.
 */
export function Dropdown({
  value,
  options,
  onChange,
  placeholder,
  className = "",
  disabled = false,
  id,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
}: {
  value: string;
  options: readonly DropdownOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [place, setPlace] = useState<Placement | null>(null);
  const fieldRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const listId = useId();
  const selectedIndex = options.findIndex((o) => o.value === value);
  const selected = options[selectedIndex] ?? null;

  const close = useCallback(() => {
    setOpen(false);
    setPlace(null);
  }, []);

  const show = (at = selectedIndex >= 0 ? selectedIndex : firstEnabled(options)) => {
    if (disabled || options.length === 0) return;
    typed.current = { text: "", at: 0 };
    setActive(at);
    setOpen(true);
  };

  const pick = (index: number) => {
    const option = options[index];
    if (option && !option.disabled) onChange(option.value);
    close();
  };

  useLayoutEffect(() => {
    if (!open) return;
    const reposition = () => {
      const field = fieldRef.current?.getBoundingClientRect();
      const list = listRef.current;
      if (!field || !list) return;
      if (field.bottom < 0 || field.top > window.innerHeight) return close();
      const wanted = { width: list.scrollWidth + 2, height: Math.min(MAX_LIST, list.scrollHeight + 2) };
      setPlace(placeList(field, wanted, { width: window.innerWidth, height: window.innerHeight }, getComputedStyle(list).direction === "rtl"));
    };
    reposition();
    const onScroll = (e: Event) => {
      if (e.target !== listRef.current) reposition();
    };
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!fieldRef.current?.contains(target) && !listRef.current?.contains(target)) close();
    };
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("blur", close);
    };
  }, [open, close]);

  const placed = place !== null;
  useEffect(() => {
    if (placed) listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [placed, active]);

  const onKeyDown = (e: KeyboardEvent) => {
    const take = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (e.ctrlKey || e.metaKey) return;
    const letter = e.key.length === 1 && e.key !== " " && !e.altKey;
    if (!open) {
      if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown" || e.key === "ArrowUp") {
        take();
        show();
      } else if (letter) {
        const hit = typeAhead(options, e.key, selectedIndex);
        if (hit >= 0) {
          take();
          show(hit);
          typed.current = { text: e.key, at: e.timeStamp };
        }
      }
      return;
    }
    if (e.key === "Tab") return pick(active);
    take();
    if (e.key === "Escape" || (e.key === "ArrowUp" && e.altKey)) close();
    else if (e.key === "Enter" || e.key === " ") pick(active);
    else if (e.key === "ArrowDown") setActive(moveActive(options, active, 1));
    else if (e.key === "ArrowUp") setActive(moveActive(options, active, -1));
    else if (e.key === "PageDown") setActive(moveActive(options, active, PAGE));
    else if (e.key === "PageUp") setActive(moveActive(options, active, -PAGE));
    else if (e.key === "Home") setActive(firstEnabled(options));
    else if (e.key === "End") setActive(lastEnabled(options));
    else if (letter) {
      const text = e.timeStamp - typed.current.at < 700 ? typed.current.text + e.key : e.key;
      typed.current = { text, at: e.timeStamp };
      const hit = typeAhead(options, text, active);
      if (hit >= 0) setActive(hit);
    }
  };

  return (
    <div className={`relative ${className}`}>
      <button
        ref={fieldRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        disabled={disabled}
        title={t(selected?.label)}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKeyDown}
        onBlur={close}
        className="field flex w-full items-center justify-between gap-3 text-start disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          {selected?.icon}
          <FitText className={`${selected ? "text-ink" : "text-ink-subtle"}`}>{t(selected?.label) ?? placeholder ?? ""}</FitText>
        </span>
        <ChevronDown
          size={18}
          strokeWidth={2}
          className={`shrink-0 text-ink-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open &&
        createPortal(
          <div
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label={ariaLabel}
            // keep the focus, and with it the keyboard, on the field
            onMouseDown={(e) => e.preventDefault()}
            style={place ?? { left: 0, top: 0, visibility: "hidden" }}
            className="fixed z-[500] max-w-[calc(100vw-16px)] overflow-y-auto overscroll-contain rounded-xl border border-edge bg-elevated p-1.5 text-ink shadow-[0_18px_50px_-15px_rgba(0,0,0,0.75)] [scrollbar-width:thin]"
          >
            {options.map((o, i) => {
              const isSelected = i === selectedIndex;
              return (
                <div
                  key={o.value}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={o.disabled || undefined}
                  data-index={i}
                  onPointerMove={() => !o.disabled && active !== i && setActive(i)}
                  onClick={() => !o.disabled && pick(i)}
                  className={`flex min-h-11 items-center justify-between gap-4 rounded-lg px-3 py-1.5 text-field transition-colors ${
                    o.disabled
                      ? "cursor-not-allowed text-ink-subtle"
                      : `cursor-pointer ${i === active ? "bg-raised text-ink" : isSelected ? "text-ink" : "text-ink-muted"}`
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    {o.icon}
                    <span className="flex min-w-0 flex-col">
                      <span className="break-words">{t(o.label)}</span>
                      {o.hint && <span className="text-body text-ink-muted">{o.hint}</span>}
                    </span>
                  </span>
                  <Check size={17} strokeWidth={2.4} aria-hidden className={`shrink-0 text-accent ${isSelected ? "" : "invisible"}`} />
                </div>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}
