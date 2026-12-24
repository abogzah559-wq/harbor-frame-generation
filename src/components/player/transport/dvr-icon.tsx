/** The usual sign of a record button: a dot in a ring, red while it records. */
export function DvrIcon({ recording = false, size = 24 }: { recording?: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      {!recording && <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.9" />}
      <circle cx="12" cy="12" r={recording ? 6 : 4.5} fill={recording ? "var(--color-danger)" : "currentColor"}>
        {recording && <animate attributeName="opacity" values="1;0.35;1" dur="1.4s" repeatCount="indefinite" />}
      </circle>
    </svg>
  );
}
