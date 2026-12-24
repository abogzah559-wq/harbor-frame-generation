/** The drawings on the window's own buttons, the same in the title bar and in the player. */
const GLYPHS = {
  minimize: <path d="M3 6.5h7" strokeLinecap="round" />,
  maximize: <rect x="3" y="3" width="7" height="7" rx="1.2" />,
  restore: (
    <>
      <rect x="2.5" y="4.5" width="6" height="6" rx="1" />
      <path d="M5 4.5V3a.5.5 0 0 1 .5-.5h5a.5.5 0 0 1 .5.5v5a.5.5 0 0 1-.5.5H9" />
    </>
  ),
  close: <path d="M3.5 3.5l6 6M9.5 3.5l-6 6" strokeLinecap="round" />,
};

export function WindowGlyph({ name, size = 16 }: { name: keyof typeof GLYPHS; size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 13 13" fill="none" stroke="currentColor" strokeWidth="1.4">
      {GLYPHS[name]}
    </svg>
  );
}
