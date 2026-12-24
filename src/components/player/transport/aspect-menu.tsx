import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CROP_PRESETS } from "@/views/player/hooks/use-video-fill";
import { PICTURE_KEYS, PICTURE_TEMPLATES, TweakSlider, useTweaks } from "@/views/settings/mpv-panel/dials";
import { useT } from "@/lib/i18n";
import { useMenuSide } from "../menu-side";
import { MenuHeader, MenuPanel, PickRow } from "./menu-parts";
import { Tooltip } from "./tooltip";

export function AspectMenu({
  mode,
  onMode,
  onOpenChange,
}: {
  mode: string;
  onMode: (id: string) => void;
  onOpenChange?: (open: boolean) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const { right, measure } = useMenuSide(wrap, 360);
  const { tweaks, setTweak, applyPatch } = useTweaks();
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
  const aspectActive = mode !== "fit";
  const pictureActive = PICTURE_KEYS.some((k) => tweaks[k] != null && tweaks[k] !== "");
  const accent = open || aspectActive || pictureActive;
  const current = CROP_PRESETS.find((m) => m.id === mode);
  return (
    <div ref={wrap} className="relative">
      <Tooltip label={t("Picture")}>
        <button
          onClick={() => {
            if (!open) measure();
            setOpen((o) => !o);
          }}
          aria-expanded={open}
          aria-label={t("Picture")}
          className={`flex h-12 min-w-[var(--bar-button,3rem)] items-center justify-center gap-1 rounded-full px-1.5 transition-[background-color,color] ${
            accent ? "bg-white/22 text-white hover:bg-white/30" : "text-white/85 hover:bg-white/10 hover:text-white"
          }`}
        >
          <SlidersHorizontal size={22} strokeWidth={1.9} />
          {aspectActive && current ? (
            <span className="text-caption font-bold tabular-nums">{current.label}</span>
          ) : null}
        </button>
      </Tooltip>
      {open && (
        <MenuPanel right={right} className="max-h-[70vh] w-[360px]">
          <MenuHeader title={t("Picture")} onClose={() => setOpen(false)}>
            {pictureActive && (
              <button
                type="button"
                onClick={() => applyPatch(Object.fromEntries(PICTURE_KEYS.map((k) => [k, null])))}
                className="btn btn-sm btn-quiet"
              >
                <RotateCcw size={16} strokeWidth={2} />
                {t("Reset")}
              </button>
            )}
          </MenuHeader>
          <div className="min-h-0 overflow-y-auto">
            <div className="p-3">
              <div className="flex flex-wrap gap-1.5 px-1">
                {PICTURE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    title={t(tpl.sub)}
                    onClick={() => applyPatch(tpl.patch)}
                    className="rounded-full border border-edge-soft bg-canvas/40 px-3 py-1.5 text-body font-semibold text-ink-muted transition-colors hover:border-edge hover:text-ink"
                  >
                    {t(tpl.label)}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-col">
                <TweakSlider compact tweaks={tweaks} setTweak={setTweak} mpvKey="brightness" label={t("Brightness")} min={-50} max={50} step={1} def={0} />
                <TweakSlider compact tweaks={tweaks} setTweak={setTweak} mpvKey="contrast" label={t("Contrast")} min={-50} max={50} step={1} def={0} />
                <TweakSlider compact tweaks={tweaks} setTweak={setTweak} mpvKey="saturation" label={t("Saturation")} min={-50} max={50} step={1} def={0} />
                <TweakSlider compact tweaks={tweaks} setTweak={setTweak} mpvKey="gamma" label={t("Gamma")} min={-50} max={50} step={1} def={0} />
                <TweakSlider compact tweaks={tweaks} setTweak={setTweak} mpvKey="sharpen" label={t("Sharpen")} min={0} max={2} step={0.05} def={0} fmt={(v) => v.toFixed(2)} />
              </div>
          </div>
          <div className="border-t border-edge-soft/60 p-2">
            <h3 className="px-3 py-2 text-body font-semibold text-ink-muted">{t("Aspect ratio")}</h3>
            <div className="flex flex-col gap-0.5">
              {CROP_PRESETS.map((m) => (
                <PickRow
                  key={m.id}
                  on={m.id === mode}
                  label={t(m.label)}
                  hint={m.id === "fit" ? t("default") : undefined}
                  onClick={() => {
                    onMode(m.id);
                    setOpen(false);
                  }}
                />
              ))}
            </div>
          </div>
          </div>
        </MenuPanel>
      )}
    </div>
  );
}
