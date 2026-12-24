import { Check, ChevronDown, Download, FolderOpen, Gauge, Loader2, Minus, Plus, RotateCcw, Sparkles, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n";
import { useEscape } from "@/lib/use-escape";
import {
  BOOST_MODELS,
  DEFAULT_BOOST_CONFIG,
  boostAllowSmaller,
  boostPlayWithout,
  boostSaveConfig,
  boostRecalibrate,
  boostStatus,
  openBoostLog,
  useBoost,
  type BoostConfig,
  type BoostPlan,
  type BoostProfile,
  type BoostStatus,
  type TooHeavy,
  stepLabel,
} from "@/lib/boost";
import { tooHeavyText } from "./too-heavy-note";

/*
 * Boost settings, drawn with Harbor's own tokens (canvas / elevated / edge /
 * ink / accent) so it follows the active theme and reads right-to-left in
 * Arabic. Every visible string goes through t().
 */

type T = (key: string, vars?: Record<string, string | number>) => string;
type Opt<V extends string | number> = { value: V; label: string; hint?: string };

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-edge-soft bg-canvas/40 p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-caption font-semibold text-ink-subtle">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-0.5">
        <span className="text-label font-medium text-ink">{label}</span>
        {hint && <span className="text-body leading-snug text-ink-muted">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function Pills<V extends string | number>({
  value,
  options,
  onChange,
}: {
  value: V;
  options: Opt<V>[];
  onChange: (v: V) => void;
}) {
  return (
    <div className="flex w-fit max-w-full flex-wrap gap-1 rounded-xl bg-elevated/50 p-1 ring-1 ring-edge-soft/60">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          onClick={() => onChange(o.value)}
          title={o.hint}
          className={`rounded-full px-3.5 py-1.5 text-body font-semibold transition-colors ${
            value === o.value ? "bg-ink text-canvas" : "text-ink-muted hover:bg-raised hover:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Switch({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex items-center justify-between gap-4 rounded-xl py-1 text-start"
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-label font-medium text-ink">{label}</span>
        {hint && <span className="text-body leading-snug text-ink-muted">{hint}</span>}
      </span>
      <span aria-hidden className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors ${on ? "bg-accent" : "bg-edge"}`}>
        <span
          className={`h-5 w-5 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.4)] transition-transform ${
            on ? "translate-x-5 rtl:-translate-x-5" : ""
          }`}
        />
      </span>
    </button>
  );
}

function Stepper({
  value,
  min,
  max,
  step = 1,
  suffix,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (v: number) => void;
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  return (
    <div className="flex h-10 w-fit items-center gap-1 rounded-full bg-elevated/50 p-1 ring-1 ring-edge-soft/60">
      <button
        type="button"
        onClick={() => onChange(clamp(value - step))}
        className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-raised hover:text-ink"
        aria-label="-"
      >
        <Minus size={14} />
      </button>
      <span className="min-w-[64px] text-center text-label font-semibold tabular-nums text-ink">
        {value}
        {suffix}
      </span>
      <button
        type="button"
        onClick={() => onChange(clamp(value + step))}
        className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-raised hover:text-ink"
        aria-label="+"
      >
        <Plus size={14} />
      </button>
    </div>
  );
}

function Range({
  value,
  min,
  max,
  step = 1,
  suffix = "",
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (v: number) => void;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="flex items-center gap-3">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="hb-range h-1.5 w-full cursor-pointer appearance-none rounded-full"
        style={{
          background: `linear-gradient(to var(--hb-dir, right), var(--color-accent) ${pct}%, var(--color-edge) ${pct}%)`,
        }}
      />
      <span className="w-10 text-end text-body font-semibold tabular-nums text-ink-muted">
        {value}
        {suffix}
      </span>
    </div>
  );
}

function ModelList({ value, onChange, t }: { value: BoostProfile["model"]; onChange: (v: BoostProfile["model"]) => void; t: T }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {BOOST_MODELS.map((m) => {
        const active = m.id === value;
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => onChange(m.id)}
            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-start transition-colors ${
              active ? "border-accent bg-accent-soft" : "border-edge-soft hover:border-edge hover:bg-raised/40"
            }`}
          >
            <span className="flex min-w-0 flex-col">
              <span className="text-label font-semibold text-ink">{m.label}</span>
              <span className="text-caption text-ink-muted">{t(m.note)}</span>
            </span>
            {active && <Check size={15} className="shrink-0 text-accent" />}
          </button>
        );
      })}
    </div>
  );
}

/** What Boost is doing to the video on screen right now. */
function NowPlaying({
  calibrating,
  plan,
  tooHeavy,
  fallback,
  gpuNow,
  limit,
  onAllowSmaller,
  t,
}: {
  calibrating: boolean;
  plan: BoostPlan | null;
  tooHeavy: TooHeavy | null;
  fallback: boolean;
  gpuNow: number | null;
  limit: number;
  onAllowSmaller: () => void;
  t: T;
}) {
  let title: ReactNode = null;
  let detail: string | null = null;
  if (calibrating) {
    title = t("Measuring your GPU…");
    detail = t("Once only, about 10 seconds.");
  } else if (fallback) {
    title = t("Smooth mode is on instead.");
    detail = t("AI frames could not run for this video. The reason is in the Boost log.");
  } else if (tooHeavy) {
    title = t("This video plays without new frames");
    detail = tooHeavyText(tooHeavy, t);
  } else if (plan?.idle) {
    title = t("This video already fills your screen's refresh rate");
    detail = t("There are no frames to add, so your GPU stays free.");
  } else if (plan) {
    title = (
      <span dir="ltr">
        {plan.srcHeight}p · {Math.round(plan.srcFps)} → {Math.round(plan.outFps)} {t("frames per second")}
      </span>
    );
    detail =
      plan.maxHeight > 0
        ? t("New frames are made at {h}p and scaled up. The video's own frames are untouched.", { h: plan.height })
        : plan.index === 0
          ? t("Best quality this video can get, within your limit.")
          : t("Screen {hz} Hz. Your GPU makes {f} new frames a second at 1080p with this model.", { hz: plan.refresh, f: plan.speed1080 });
  }
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl bg-accent-soft px-3 py-2.5">
      {calibrating ? (
        <Loader2 size={18} className="shrink-0 animate-spin text-accent" />
      ) : (
        <Gauge size={18} className="shrink-0 text-accent" />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-label font-semibold text-ink">{title}</span>
        {detail && <span className="text-caption text-ink-muted">{detail}</span>}
      </div>
      {plan && !plan.idle && !calibrating && gpuNow != null && (
        <div className="flex shrink-0 flex-col items-end">
          <span className={`text-label font-semibold tabular-nums ${gpuNow > limit + 5 ? "text-danger" : "text-ink"}`} dir="ltr">
            {gpuNow}% / {limit}%
          </span>
          <span className="text-caption text-ink-muted">{t("GPU use")}</span>
        </div>
      )}
      {tooHeavy && !tooHeavy.speed && !calibrating && (
        <div data-boost-answers className="flex w-full flex-col gap-2">
          <button type="button" onClick={onAllowSmaller} className="btn btn-sm h-auto min-h-10 whitespace-normal py-2">
            {t("Allow a smaller size for new frames only")}
          </button>
          {tooHeavy.ask && (
            <button type="button" onClick={() => boostPlayWithout()} className="btn btn-sm h-auto min-h-10 whitespace-normal py-2">
              {t("Play this video without Boost")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function mb(n: number) {
  return `${(n / 1048576).toFixed(1)} MB`;
}

export function BoostSettingsModal({ onClose }: { onClose: () => void }) {
  const t = useT();
  const { config: saved, error, notice, progress, plan, tooHeavy, calibrating, gpuNow, fallback } = useBoost();
  const [cfg, setCfg] = useState<BoostConfig>(saved);
  const [status, setStatus] = useState<BoostStatus | null>(null);
  const [saving, setSaving] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const p = cfg.profile;
  const set = (patch: Partial<BoostProfile>) => setCfg((c) => ({ ...c, profile: { ...c.profile, ...patch } }));

  useEffect(() => {
    boostStatus().then(setStatus).catch(() => setStatus(null));
  }, [progress]);
  useEscape(true, onClose);

  const save = async () => {
    setSaving(true);
    await boostSaveConfig(cfg);
    setSaving(false);
    onClose();
  };

  const needsDownload =
    !!status &&
    ((p.scalingType !== "Off" && !status.shaders) ||
      (p.frameGeneration === "RIFE" && (!status.runtime || !status.rife || !status.models.includes(p.model))));

  const fgOptions: Opt<BoostProfile["frameGeneration"]>[] = [
    { value: "Off", label: t("Off") },
    { value: "RIFE", label: t("AI (RIFE)") },
    { value: "Smooth", label: t("Smooth") },
  ];
  const fgHint =
    p.frameGeneration === "RIFE"
      ? t("Creates new in-between frames with AI. Smoothest, needs a capable GPU.")
      : p.frameGeneration === "Smooth"
        ? t("Blends frames to your screen's refresh rate. Very light, works on any GPU.")
        : t("Frame generation is off. Upscaling can still be used.");

  const resOptions: Opt<BoostProfile["procRes"]>[] = [
    { value: "auto", label: t("Same as the video") },
    { value: "1080", label: "1080p" },
    { value: "720", label: "720p" },
  ];
  const resHint =
    p.procRes === "auto"
      ? t("New frames are made at the video's own size, 4K included. If your card is slower than that, only the frame rate goes down.")
      : t("Only new frames are limited to {h}p, then scaled up to the video's size. The video's own frames stay untouched.", { h: p.procRes });
  const outHint =
    p.fgMode === "auto"
      ? t("Picks the highest frame rate that fits your GPU limit: a whole multiple of the video's, spread evenly over your screen's refresh rate.")
      : p.fgMode === "fixed"
        ? t("Tip: X2 on a 24 fps episode gives 48 fps. Higher needs a strong GPU.")
        : t("Your own frame rate, capped at the screen's refresh rate.");

  const scaleOptions: Opt<BoostProfile["scalingType"]>[] = [
    { value: "Off", label: t("Off") },
    { value: "FSR", label: "FSR" },
    { value: "NIS", label: "NIS" },
    { value: "CAS", label: "CAS" },
  ];

  const host = (typeof document !== "undefined" && (document.fullscreenElement as HTMLElement | null)) || document.body;

  const components: Array<{ label: string; ok: boolean; show: boolean }> = [
    { label: t("Upscaling shaders"), ok: !!status?.shaders, show: true },
    { label: t("VapourSynth runtime"), ok: !!status?.runtime, show: true },
    { label: t("RIFE engine"), ok: !!status?.rife, show: true },
    { label: t("Model {m}", { m: p.model }), ok: !!status?.models.includes(p.model), show: p.frameGeneration === "RIFE" },
  ];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[2147483000] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onKeyUp={(e) => e.stopPropagation()}
    >
      <style>{`
        .hb-range::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:16px;height:16px;border-radius:9999px;background:var(--color-ink);border:3px solid var(--color-accent)}
        [dir="rtl"] .hb-range{--hb-dir:left}
        .hb-scroll::-webkit-scrollbar{width:8px}.hb-scroll::-webkit-scrollbar-thumb{background:var(--color-edge);border-radius:8px}
      `}</style>
      <div className="flex max-h-[92vh] w-[620px] max-w-full flex-col overflow-hidden rounded-2xl border border-edge bg-elevated text-ink lg:w-[1080px] min-[90rem]:w-[1380px] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85)]">
        <header className="flex items-center gap-3 px-6 pb-4 pt-5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
            <Sparkles size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-heading font-bold text-ink">{t("Harbor Boost")}</h2>
            <p className="text-body text-ink-muted">{t("Runs inside Harbor's player. No other program needed.")}</p>
          </div>
          <button
            type="button"
            onClick={() => setCfg(DEFAULT_BOOST_CONFIG)}
            className="btn btn-icon btn-quiet"
            title={t("Reset to defaults")}
            aria-label={t("Reset to defaults")}
          >
            <RotateCcw size={18} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-icon btn-quiet"
            aria-label={t("Close")}
          >
            <X size={20} />
          </button>
        </header>

        <div className="hb-scroll grid flex-1 gap-3 overflow-y-auto px-6 pb-6 lg:grid-cols-2 lg:items-start min-[90rem]:grid-cols-3">
          <div className="flex min-w-0 flex-col gap-3">
            <Section title={t("Frame generation")}>
              <Field label={t("Type")} hint={fgHint}>
                <Pills value={p.frameGeneration} options={fgOptions} onChange={(v) => set({ frameGeneration: v })} />
              </Field>

              {p.frameGeneration === "RIFE" && (calibrating || plan || tooHeavy || fallback) && (
                <NowPlaying
                  calibrating={calibrating}
                  plan={plan}
                  tooHeavy={tooHeavy}
                  fallback={fallback}
                  gpuNow={gpuNow}
                  limit={saved.profile.maxGpu}
                  onAllowSmaller={() => {
                    set({ allowSmaller: true }); // what is saved from here later says so too
                    void boostAllowSmaller();
                  }}
                  t={t}
                />
              )}

              {p.frameGeneration === "RIFE" && (
                <>
                  <Field label={t("Model")}>
                    <ModelList value={p.model} onChange={(v) => set({ model: v })} t={t} />
                  </Field>

                  <Field label={t("Output")} hint={outHint}>
                    <div className="flex flex-wrap items-center gap-2">
                      <Pills
                        value={p.fgMode}
                        options={[
                          { value: "auto", label: t("Auto") },
                          { value: "fixed", label: t("Multiplier") },
                          { value: "target", label: t("Target FPS") },
                        ]}
                        onChange={(v) => set({ fgMode: v })}
                      />
                      {p.fgMode === "auto" ? null : p.fgMode === "fixed" ? (
                        <Pills
                          value={p.multiplier}
                          options={[
                            { value: 2, label: "2x" },
                            { value: 3, label: "3x" },
                            { value: 4, label: "4x" },
                          ]}
                          onChange={(v) => set({ multiplier: v })}
                        />
                      ) : (
                        <Stepper value={Math.max(30, p.target)} min={30} max={240} step={6} suffix=" fps" onChange={(v) => set({ target: v })} />
                      )}
                    </div>
                  </Field>

                  <Field label={t("Size of new frames")} hint={resHint}>
                    <Pills value={p.procRes} options={resOptions} onChange={(v) => set({ procRes: v })} />
                  </Field>
                  <Switch
                    label={t("Allow a smaller size for new frames")}
                    hint={t("Only for videos your card can't manage at the size above. The video's own frames stay at full size.")}
                    on={p.allowSmaller}
                    onChange={(v) => set({ allowSmaller: v })}
                  />
                </>
              )}
            </Section>
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            {p.frameGeneration === "RIFE" && (
              <Section title={t("Performance")}>
                <Field
                  label={t("Head start")}
                  hint={t("RIFE works this far ahead of the picture, so heavy scenes never stutter. Uses more memory and takes a moment longer after a seek. Shorter for videos above 1080p.")}
                >
                  <Pills
                    value={p.lookahead ?? 0}
                    options={[
                      { value: 0, label: t("Off") },
                      { value: 1, label: t("1 s") },
                      { value: 2, label: t("2 s") },
                    ]}
                    onChange={(v) => set({ lookahead: v })}
                  />
                </Field>

                <Field
                  label={t("GPU limit")}
                  hint={t("Boost keeps total GPU use under this by lowering the frame rate when needed.")}
                >
                  <Range value={p.maxGpu} min={50} max={95} step={5} suffix="%" onChange={(v) => set({ maxGpu: v })} />
                  {gpuNow != null && (
                    <span className="text-body text-ink-muted">{t("Measured now: {n}%", { n: gpuNow })}</span>
                  )}
                </Field>

                <div className="flex flex-col gap-1 border-t border-edge-soft pt-2">
                  <Switch
                    label={t("Scene detection")}
                    hint={t("Skips blending across hard cuts, so scene changes stay clean.")}
                    on={p.sceneDetect}
                    onChange={(v) => set({ sceneDetect: v })}
                  />
                  <Switch
                    label={t("Faster motion estimation")}
                    hint={t("Estimates motion at half resolution. Lighter, slightly less precise.")}
                    on={p.flowScale < 75}
                    onChange={(v) => set({ flowScale: v ? 50 : 100 })}
                  />
                </div>
              </Section>
            )}

            <Section title={t("General")}>
              <Switch
                label={t("Stay on for the next episodes")}
                on={cfg.remember}
                onChange={(v) => setCfg((c) => ({ ...c, remember: v }))}
              />
            </Section>

            {p.frameGeneration === "RIFE" && (
              <Section
                title={t("Advanced")}
                aside={
                  <button
                    type="button"
                    onClick={() => setAdvanced((v) => !v)}
                    className="flex items-center gap-1 rounded-full px-2 py-1 text-body font-semibold text-ink-muted hover:bg-raised hover:text-ink"
                  >
                    {advanced ? t("Hide") : t("Show")}
                    <ChevronDown size={14} className={`transition-transform ${advanced ? "rotate-180" : ""}`} />
                  </button>
                }
              >
                {advanced && (
                  <>
                    <Field label={t("Graphics card")} hint={t("Auto picks the dedicated GPU. Change it only if frame generation runs on the wrong one.")}>
                      <Pills
                        value={p.gpuId}
                        options={[
                          { value: -1, label: t("Auto") },
                          { value: 0, label: "GPU 0" },
                          { value: 1, label: "GPU 1" },
                          { value: 2, label: "GPU 2" },
                        ]}
                        onChange={(v) => set({ gpuId: v })}
                      />
                    </Field>
                    <Field
                      label={t("Measure GPU again")}
                      hint={t("Use after changing the graphics card or driver. Takes a few seconds.")}
                    >
                      <button
                        type="button"
                        disabled={calibrating}
                        onClick={() => void boostRecalibrate()}
                        className="flex h-9 w-fit items-center gap-2 rounded-full bg-elevated/50 px-4 text-body font-semibold text-ink ring-1 ring-edge-soft/60 hover:bg-raised disabled:opacity-60"
                      >
                        {calibrating ? <Loader2 size={14} className="animate-spin" /> : <Gauge size={14} />}
                        {t("Measure now")}
                      </button>
                    </Field>
                    <Field label={t("GPU threads")} hint={t("Auto uses the fewest that reach your card's full speed.")}>
                      <Pills
                        value={p.gpuThreads}
                        options={[{ value: 0, label: t("Auto") }, ...[1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))]}
                        onChange={(v) => set({ gpuThreads: v })}
                      />
                    </Field>
                    <Field
                      label={t("Sync mode")}
                      hint={t("Auto locks frames to the screen, and follows the sound instead on G-Sync and FreeSync screens.")}
                    >
                      <Pills
                        value={p.sync}
                        options={[
                          { value: "auto", label: t("Auto") },
                          { value: "display", label: t("Screen") },
                          { value: "audio", label: t("Sound") },
                        ]}
                        onChange={(v) => set({ sync: v })}
                      />
                    </Field>
                  </>
                )}
              </Section>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-3 lg:col-span-2 lg:grid lg:grid-cols-3 min-[90rem]:col-span-1 min-[90rem]:flex">
            <Section title={t("Upscaling")}>
              <Field label={t("Type")} hint={t("Sharpens the picture when it is scaled up to your screen.")}>
                <Pills value={p.scalingType} options={scaleOptions} onChange={(v) => set({ scalingType: v })} />
              </Field>
              {p.scalingType !== "Off" && (
                <Field label={t("Sharpness")}>
                  <Range value={p.sharpness} min={0} max={10} onChange={(v) => set({ sharpness: v })} />
                </Field>
              )}
            </Section>

            <Section title={t("Boost log")}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="min-w-0 flex-1 text-body leading-snug text-ink-muted">
                  {t("A text file about how Boost runs on this PC. It stays here and is never sent; share it yourself if you need help.")}
                </p>
                <button
                  type="button"
                  onClick={() => void openBoostLog().catch(() => {})}
                  className="flex h-9 shrink-0 items-center gap-2 rounded-full bg-elevated/50 px-4 text-body font-semibold text-ink ring-1 ring-edge-soft/60 hover:bg-raised"
                >
                  <FolderOpen size={14} />
                  {t("Open the log file")}
                </button>
              </div>
            </Section>

            <Section title={t("Components")}>
              <div className="flex flex-wrap gap-1.5">
                {components
                  .filter((c) => c.show)
                  .map((c) => (
                    <span
                      key={c.label}
                      className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-body font-medium ring-1 ${
                        c.ok ? "text-success ring-success/35" : "text-ink-muted ring-edge-soft"
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${c.ok ? "bg-success" : "bg-ink-subtle"}`} />
                      {c.label}
                      <span className="text-ink-subtle">· {c.ok ? t("Ready") : t("Not downloaded")}</span>
                    </span>
                  ))}
              </div>
              {progress ? (
                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-body text-ink-muted">
                    <span>
                      {stepLabel(progress.step)}
                    </span>
                    <span className="tabular-nums">
                      {progress.total ? `${mb(progress.done)} / ${mb(progress.total)}` : mb(progress.done)}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-edge-soft">
                    <div
                      className="h-full rounded-full bg-accent transition-[width]"
                      style={{ width: progress.total ? `${Math.min(100, (progress.done / progress.total) * 100)}%` : "30%" }}
                    />
                  </div>
                </div>
              ) : needsDownload ? (
                <div className="flex items-center gap-2 text-body text-ink-muted">
                  <Download size={14} />
                  {p.frameGeneration === "RIFE"
                    ? t("About 60 MB downloads once, the first time you turn it on.")
                    : t("A small download happens once, the first time you turn it on.")}
                </div>
              ) : null}
            </Section>
          </div>
        </div>

        <footer className="relative flex items-center gap-2 border-t border-edge-soft px-6 py-3 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-6 before:bg-gradient-to-t before:from-elevated before:to-transparent">
          <div
            className={`line-clamp-2 min-w-0 flex-1 text-body ${error ? "text-danger" : "text-ink-muted"}`}
            title={error ?? notice ?? ""}
          >
            {error ?? status?.primeError ?? notice ?? ""}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-quiet"
          >
            {t("Cancel")}
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="btn btn-primary"
          >
            {saving ? t("Applying…") : t("Save")}
          </button>
        </footer>
      </div>
    </div>,
    host,
  );
}
