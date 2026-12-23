/** How much of a programme has gone by. */
export function ProgressLine({ value, className = "" }: { value: number; className?: string }) {
  return (
    <span className={`block h-1 overflow-hidden rounded-full bg-ink/15 ${className}`}>
      <span className="block h-full rounded-full bg-danger" style={{ width: `${value * 100}%` }} />
    </span>
  );
}
