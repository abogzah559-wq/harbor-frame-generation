import { Check, FlaskConical } from "lucide-react";
import { createPortal } from "react-dom";
import { PageBar } from "@/chrome/page-bar";
import { BETA_THEMES, type ThemePreset } from "@/lib/theme";
import { useEscape } from "@/lib/use-escape";
import { t, t as uiText } from "@/lib/i18n";

export function BetaThemesCard({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex flex-col overflow-hidden rounded-xl border border-edge-soft bg-surface text-start transition-all hover:border-edge min-h-10"
    >
      <div className="relative flex h-40 w-full items-center justify-center overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_28%_18%,#3574fc_0%,transparent_55%),radial-gradient(ellipse_70%_60%_at_82%_92%,#775bf4_0%,transparent_60%),linear-gradient(135deg,#0c0c0c,#111827)]" />
        <span className="relative flex items-center gap-1.5 rounded-full border border-white/20 bg-black/70 px-3 py-1 text-caption font-bold text-white">
          <FlaskConical size={12} strokeWidth={2.4} /> {uiText("Beta")}
        </span>
        <div className="absolute bottom-0 left-0 right-0 flex h-2">
          <span className="flex-1 bg-[#3574fc]" />
          <span className="flex-1 bg-[#775bf4]" />
          <span className="flex-1 bg-[#111827]" />
        </div>
      </div>
      <div className="flex flex-col gap-1 p-4">
        <span className="text-subtitle font-semibold text-ink">{uiText("Beta themes")}</span>
        <span className="text-body text-ink-muted">
          {t("{n} experimental themes copied from other apps. Click to explore.", { n: count })}
        </span>
      </div>
    </button>
  );
}

export function BetaThemesModal({
  open,
  activeId,
  onActivate,
  onClose,
}: {
  open: boolean;
  activeId: string;
  onActivate: (id: string) => void;
  onClose: () => void;
}) {
  useEscape(open, onClose);

  if (!open) return null;

  return createPortal(
    <div
      aria-modal="true"
      className="fixed inset-0 z-[215] flex flex-col bg-canvas/95 backdrop-blur-md"
      role="dialog"
      aria-label={uiText("Beta themes")}
    >
      <PageBar
        title={uiText("Beta themes")}
        text={uiText("Experimental 1:1 ports of other apps. Rough edges expected.")}
        onBack={onClose}
      />

      <div className="min-h-0 flex-1 overflow-y-auto px-gutter py-8">
        <div className="mx-auto grid max-w-[900px] gap-5 sm:grid-cols-2">
          {BETA_THEMES.map((t) => (
            <BetaCard key={t.id} theme={t} active={activeId === t.id} onActivate={() => onActivate(t.id)} />
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function BetaCard({
  theme,
  active,
  onActivate,
}: {
  theme: ThemePreset;
  active: boolean;
  onActivate: () => void;
}) {
  const hasImage = !!theme.previewImage;
  const bg = theme.background?.image ?? `linear-gradient(135deg, ${theme.swatch[0]}, ${theme.swatch[1]})`;
  return (
    <div
      className={`flex flex-col overflow-hidden rounded-xl border transition-all ${
        active
          ? "border-accent shadow-[0_0_0_2px_var(--color-accent-soft),0_18px_40px_-22px_rgba(0,0,0,0.35)]"
          : "border-edge-soft bg-surface hover:border-edge"
      }`}
    >
      <div
        className="relative h-48 w-full"
        style={
          hasImage
            ? {
                backgroundImage: `url(${theme.previewImage})`,
                backgroundSize: "contain",
                backgroundPosition: "center",
                backgroundRepeat: "no-repeat",
                backgroundColor: theme.swatch[0],
              }
            : { background: bg }
        }
      >
        {active && (
          <span className="absolute end-3 top-3 flex h-7 items-center gap-1.5 rounded-full bg-accent px-2.5 text-caption font-bold text-canvas">
            <Check size={11} strokeWidth={3} /> {uiText("Active")}
          </span>
        )}
        <div className="absolute bottom-0 left-0 right-0 flex h-2">
          {theme.swatch.map((c, i) => (
            <span key={i} className="flex-1" style={{ background: c }} />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-3 p-4">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-subtitle font-semibold text-ink">{uiText(theme.name)}</span>
          {theme.blurb && (
            <span className="line-clamp-2 text-body text-ink-muted">{uiText(theme.blurb)}</span>
          )}
        </div>
        <button
          type="button"
          onClick={onActivate}
          disabled={active}
          className={`h-10 rounded-xl text-body font-semibold transition-opacity ${
            active ? "bg-elevated/70 text-ink ring-1 ring-edge" : "bg-ink text-canvas hover:opacity-90"
          }`}
        >
          {active ? uiText("Active") : uiText("Apply")}
        </button>
      </div>
    </div>
  );
}
