/** The words of a banner that is still loading: a name, a line, a story, a button. */
export function BannerSkeleton({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`flex w-[min(620px,56vw)] flex-col items-start ${className}`}>
      <div className="harbor-loading h-16 w-3/5 rounded-xl" />
      <div className="harbor-loading mt-5 h-4 w-2/5 rounded-full" />
      <div className="harbor-loading mt-5 h-4 w-full rounded-full" />
      <div className="harbor-loading mt-3 h-4 w-4/5 rounded-full" />
      <div className="harbor-loading mt-7 h-12 w-40 rounded-full" />
    </div>
  );
}
