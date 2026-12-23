import { useSettings } from "@/lib/settings";
import { SpeedTestButton } from "./speed-test";
import { t } from "@/lib/i18n";

const BANDWIDTH_PRESETS: Array<{ value: number; label: string }> = [
  { value: 0, label: "No limit" },
  { value: 25, label: "25" },
  { value: 50, label: "50" },
  { value: 100, label: "100" },
  { value: 300, label: "300" },
  { value: 500, label: "500" },
  { value: 1000, label: "1 Gbps" },
];

export function BandwidthInput() {
  const { settings, update } = useSettings();
  const cap = settings.bandwidthMbps;
  const summary =
    cap === 0
      ? t("No filter. All bitrates considered equally.")
      : t("Streams over {n} Mbps will rank lower, even when cached.", { n: cap });
  return (
    <div id="set-internet-speed" className="scroll-mt-28 flex flex-col gap-4 rounded-2xl border border-edge-soft bg-canvas/40 p-4">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-[1_1_17rem] flex-col gap-0.5">
          <span className="text-label font-medium text-ink">{t("Internet speed")}</span>
          <span className="text-body text-ink-muted">
            {t("Pick the cap your link can sustain. Run a real speed test if you need a number.")}
          </span>
        </div>
        <SpeedTestButton />
      </div>
      <div className="flex flex-wrap gap-2">
        {BANDWIDTH_PRESETS.map((p) => {
          const selected = cap === p.value;
          return (
            <button
              key={p.value}
              type="button"
              onClick={() => update({ bandwidthMbps: p.value })}
              className={`flex h-10 items-center rounded-lg border px-3 text-body font-semibold tabular-nums transition-all ${
                selected
                  ? "border-ink bg-ink text-canvas"
                  : "border-edge-soft bg-canvas/30 text-ink-muted hover:border-edge hover:text-ink"
              }`}
            >
              {p.value === 0 ? t(p.label) : p.value === 1000 ? t(p.label) : t(`${p.label} Mbps`)}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2">
        <span className="h-1.5 w-1.5 rounded-full bg-accent shadow-[0_0_6px_rgba(0,200,140,0.5)]" />
        <span className="text-body text-ink-muted">{summary}</span>
      </div>
    </div>
  );
}
