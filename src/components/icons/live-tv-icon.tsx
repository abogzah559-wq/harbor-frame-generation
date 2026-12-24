export function LiveTvIcon({ active = false }: { active?: boolean }) {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden>
      <g stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
        <path d="M16.2 7.8a6 6 0 0 1 0 8.4" />
        <path d="M7.8 16.2a6 6 0 0 1 0-8.4" />
        <path d="M19.1 4.9a10 10 0 0 1 0 14.2" />
        <path d="M4.9 19.1a10 10 0 0 1 0-14.2" />
      </g>
      <circle cx="12" cy="12" r="2.2" fill={active ? "#ef4444" : "currentColor"} className={active ? "animate-pulse" : ""} />
    </svg>
  );
}
