export function AnimeIcon({ active = false }: { active?: boolean }) {
  return (
    <span className="relative inline-flex h-[26px] w-[26px] items-center justify-center">
      <svg
        width="26"
        height="26"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
        style={{ overflow: "visible" }}
      >
        <path d="M12 5c.67 0 1.35.09 2 .26 1.78-2 5.03-2.84 6.42-2.26 1.4.58-.42 7-.42 7 .57 1.07 1 2.24 1 3.44C21 17.9 16.97 21 12 21s-9-3-9-7.56c0-1.25.5-2.4 1-3.44 0 0-1.89-6.42-.5-7 1.39-.58 4.72.23 6.5 2.23A9.04 9.04 0 0 1 12 5Z" />
        <path d="M8 14v.5" />
        <path d="M16 14v.5" />
      </svg>
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden
        className={`pointer-events-none absolute -end-1 -top-1 ${
          active ? "animate-anger-pop" : "opacity-0"
        }`}
      >
        <g
          stroke="var(--color-danger)"
          strokeWidth="2.6"
          strokeLinecap="round"
          fill="none"
        >
          <path d="M12 3 L12 21" />
          <path d="M3 12 L21 12" />
          <path d="M5.5 5.5 L18.5 18.5" />
          <path d="M18.5 5.5 L5.5 18.5" />
        </g>
      </svg>
    </span>
  );
}
