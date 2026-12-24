/** One fact in the line under a title; it can be a link to more like it. */
export function Pill({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick?: () => void;
}) {
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="flex items-center gap-1.5 underline-offset-4 transition-colors hover:text-white hover:underline"
      >
        {children}
      </button>
    );
  }
  return <span className="flex items-center gap-1.5">{children}</span>;
}
