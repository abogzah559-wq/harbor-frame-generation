import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { IptvPlaylistSource } from "@/lib/iptv/types";
import { useT } from "@/lib/i18n";
import { useEscape } from "@/lib/use-escape";
import { FitText } from "@/components/fit-text";

export function InlineSourceSwitcher({
  sources,
  selectedId,
  onSelect,
}: {
  sources: IptvPlaylistSource[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEscape(open, () => setOpen(false));
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  if (sources.length <= 1) return null;
  const active = sources.find((s) => s.id === selectedId);

  return (
    <div ref={wrapRef} className="relative shrink-0">
      <button
        onClick={() => setOpen((v) => !v)}
        className="btn"
      >
        <span className="flex h-2 w-2 shrink-0 rounded-full bg-danger" />
        <FitText data-no-translate className="max-w-[200px]">{active?.name ?? t("Pick playlist")}</FitText>
        <ChevronDown
          size={15}
          strokeWidth={2}
          className={`text-ink-subtle transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="absolute start-0 top-[calc(100%+8px)] z-[100] w-[300px] overflow-hidden rounded-lg border border-edge-soft bg-elevated shadow-[0_18px_50px_-15px_rgba(0,0,0,0.6)]">
          <div className="border-b border-edge-soft/55 px-4 py-2.5 text-body font-semibold text-ink-muted">
            {t("Browse provider")}
          </div>
          <div className="max-h-[320px] overflow-y-auto py-1.5">
            {sources.map((s) => {
              const isActive = s.id === selectedId;
              return (
                <button
                  key={s.id}
                  onClick={() => {
                    onSelect(s.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center min-h-11 gap-2.5 px-4 py-2 text-start text-label transition-colors ${
                    isActive ? "bg-raised text-ink" : "text-ink-muted hover:bg-raised hover:text-ink"
                  }`}
                >
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      isActive ? "bg-danger" : "bg-ink-subtle/45"
                    }`}
                  />
                  <FitText data-no-translate className="flex-1">{s.name}</FitText>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
