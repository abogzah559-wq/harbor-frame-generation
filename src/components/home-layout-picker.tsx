import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { useSettingsPreviewArt } from "@/lib/settings-preview-art";

export type HomeMode = "harbor" | "classic";

const OPTIONS: { id: HomeMode; label: string; sub: string }[] = [
  {
    id: "harbor",
    label: "Harbor curated",
    sub: "Hero carousel, Top 10, Trending, In Theaters, per-service rails. Addon catalogs append underneath, deduped.",
  },
  {
    id: "classic",
    label: "Classic Stremio",
    sub: "Continue Watching, then your installed addons. Every catalog renders as its own row, install order, no dedup, no hero.",
  },
];

/** The two ways to build the home page, each drawn small with today's posters. */
export function HomeLayoutPicker({ value, onChange }: { value: HomeMode; onChange: (v: HomeMode) => void }) {
  const t = useT();
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {OPTIONS.map(({ id, label, sub }) => {
        const selected = value === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(id)}
            className={`flex flex-col overflow-hidden rounded-xl border text-start transition-colors ${
              selected ? "border-ink bg-elevated" : "border-edge-soft bg-surface hover:border-edge hover:bg-elevated"
            }`}
          >
            <Drawing mode={id} />
            <span className="flex items-start gap-3 px-5 pb-5 pt-4">
              <span
                className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                  selected ? "border-ink" : "border-ink-subtle"
                }`}
              >
                {selected && <span className="h-2.5 w-2.5 rounded-full bg-ink" />}
              </span>
              <span className="flex min-w-0 flex-col gap-1">
                <span className="text-field font-semibold text-ink">{t(label)}</span>
                <span className="text-body text-ink-muted">{t(sub)}</span>
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Drawing({ mode }: { mode: HomeMode }) {
  const art = useSettingsPreviewArt();
  const posters = art?.posters ?? [];
  const stills = art?.stills ?? [];
  const wide = (from: number) => (
    <Shelf title="w-[18%]">
      {[0, 1, 2, 3].map((i) => (
        <Tile key={i} src={stills[(from + i) % Math.max(stills.length, 1)]} ratio="aspect-video" />
      ))}
    </Shelf>
  );
  const tall = (from: number, title: string) => (
    <Shelf title={title}>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <Tile key={i} src={posters[(from + i) % Math.max(posters.length, 1)]} ratio="aspect-[2/3]" />
      ))}
    </Shelf>
  );
  return (
    <span aria-hidden className="relative block aspect-video w-full overflow-hidden bg-canvas">
      {mode === "harbor" ? (
        <>
          <span className="absolute inset-x-0 top-0 block h-[62%] bg-raised">
            {stills[0] && <img src={stills[0]} alt="" draggable={false} className="h-full w-full object-cover" />}
            <span className="harbor-scrim-side absolute inset-0" />
            <span className="harbor-scrim-bottom absolute inset-0" />
            <span className="absolute bottom-[16%] start-[5%] flex w-2/5 flex-col items-start gap-1.5">
              <Bar className="h-3 w-4/5 bg-ink" />
              <Bar className="h-1 w-full bg-ink/45" />
              <Bar className="h-1 w-3/5 bg-ink/45" />
              <Bar className="mt-1 h-3.5 w-12 bg-ink" />
            </span>
          </span>
          <span className="absolute inset-x-[5%] top-[64%] flex flex-col gap-3">{tall(0, "w-[22%]")}</span>
        </>
      ) : (
        <span className="absolute inset-x-[5%] top-[14%] flex flex-col gap-3">
          {wide(0)}
          {tall(0, "w-[14%]")}
          {tall(3, "w-[20%]")}
        </span>
      )}
      <span className="absolute inset-x-[5%] top-[3.5%] flex items-center justify-between">
        <Bar className="h-1.5 w-8 bg-ink/80" />
        <Bar className="h-2 w-1/4 bg-ink/20" />
        <Bar className="h-1.5 w-5 bg-ink/40" />
      </span>
    </span>
  );
}

function Shelf({ title, children }: { title: string; children: ReactNode }) {
  return (
    <span className="flex flex-col gap-1.5">
      <Bar className={`h-1.5 bg-ink/70 ${title}`} />
      <span className="flex gap-1.5">{children}</span>
    </span>
  );
}

function Tile({ src, ratio }: { src?: string; ratio: string }) {
  return (
    <span className={`block min-w-0 flex-1 overflow-hidden rounded-[4px] bg-raised ${ratio}`}>
      {src && <img src={src} alt="" draggable={false} className="h-full w-full object-cover" />}
    </span>
  );
}

function Bar({ className }: { className: string }) {
  return <span className={`block rounded-full ${className}`} />;
}
