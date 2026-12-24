import type { ReactNode } from "react";

type SliderProps = {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  "aria-label"?: string;
  /** What a screen reader says instead of the bare number, e.g. "120%". */
  "aria-valuetext"?: string;
  className?: string;
};

export function Slider({ value, min, max, step, onChange, className = "", ...rest }: SliderProps) {
  const at = (v: number) => (max > min ? Math.min(100, Math.max(0, ((v - min) / (max - min)) * 100)) : 0);
  const [from, fill] = [at(min < 0 ? 0 : min), at(value)].sort((a, b) => a - b);
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      style={{ "--from": `${from}%`, "--fill": `${fill}%` } as React.CSSProperties}
      className={`slider block w-full min-w-0 ${className}`}
      {...rest}
    />
  );
}

/** Name and value on one line, the slider under them: fits any width. */
export function SliderRow({
  label,
  display,
  action,
  help,
  ...slider
}: Omit<SliderProps, "aria-label" | "aria-valuetext" | "className"> & {
  label: string;
  /** The value as people read it, e.g. "120%". */
  display: string;
  /** Usually a reset button, shown next to the value. */
  action?: ReactNode;
  help?: ReactNode;
}) {
  return (
    <div className="flex flex-col">
      <div className="flex min-h-10 items-center justify-between gap-4">
        <span className="min-w-0 text-label font-medium text-ink">{label}</span>
        <span className="flex shrink-0 items-center gap-1">
          {action}
          <span className="min-w-14 text-end text-body tabular-nums text-ink-muted">
            <bdi dir="ltr">{display}</bdi>
          </span>
        </span>
      </div>
      <Slider aria-label={label} aria-valuetext={display} {...slider} />
      {help && <p className="text-body text-ink-muted">{help}</p>}
    </div>
  );
}
