import { WandSparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ANIME4K_MODES } from "@/lib/player/anime4k-modes";
import type { Anime4kChoice } from "@/views/player/hooks/use-anime4k";
import { useT } from "@/lib/i18n";
import { useMenuSide } from "../menu-side";
import { MenuHeader, MenuPanel, PickRow } from "./menu-parts";
import { Tooltip } from "./tooltip";

const OPTIONS: Array<{ id: Anime4kChoice; label: string }> = [
  { id: "auto", label: "Auto" },
  { id: "off", label: "Off" },
  ...ANIME4K_MODES.map((m) => ({ id: m.id as Anime4kChoice, label: m.label })),
];

export function Anime4kMenu({
  mode,
  onMode,
  onOpenChange,
}: {
  mode: Anime4kChoice;
  onMode: (m: Anime4kChoice) => void;
  onOpenChange?: (open: boolean) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const { right, measure } = useMenuSide(wrap, 320);
  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open]);
  const active = mode !== "auto" && mode !== "off";
  const accent = open || active;
  const current = OPTIONS.find((o) => o.id === mode);
  const sub = ANIME4K_MODES.find((m) => m.id === mode)?.sub;
  return (
    <div ref={wrap} className="relative">
      <Tooltip label={t("Anime4K upscaling")}>
        <button
          onClick={() => {
            if (!open) measure();
            setOpen((o) => !o);
          }}
          aria-expanded={open}
          aria-label={t("Anime4K upscaling")}
          className={`flex h-12 min-w-[var(--bar-button,3rem)] items-center justify-center gap-1 rounded-full px-1.5 transition-[background-color,color] ${
            accent ? "bg-white/22 text-white hover:bg-white/30" : "text-white/85 hover:bg-white/10 hover:text-white"
          }`}
        >
          <WandSparkles size={22} strokeWidth={1.9} />
          {active && current ? (
            <span className="text-caption font-bold">{current.label.replace("Mode ", "")}</span>
          ) : null}
        </button>
      </Tooltip>
      {open && (
        <MenuPanel right={right} className="max-h-[70vh] w-[320px]">
          <MenuHeader title={t("Anime4K")} onClose={() => setOpen(false)} />
          <p className="px-4 pt-3 text-body leading-snug text-ink-muted">
            {sub ? t(sub) : t("Real-time anime upscaling. GPU-intensive.")}
          </p>
          <div className="flex min-h-0 flex-col gap-0.5 overflow-y-auto p-2">
            {OPTIONS.map((o) => (
              <PickRow
                key={o.id}
                on={o.id === mode}
                label={t(o.label)}
                hint={o.id === "auto" ? t("default") : undefined}
                onClick={() => {
                  onMode(o.id);
                  setOpen(false);
                }}
              />
            ))}
          </div>
        </MenuPanel>
      )}
    </div>
  );
}
