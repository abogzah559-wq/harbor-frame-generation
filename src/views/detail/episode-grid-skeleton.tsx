export function EpisodeGridSkeleton({ count = 10 }: { count?: number }) {
  return (
    <div className="grid gap-x-4 gap-y-6 [grid-template-columns:repeat(auto-fill,minmax(200px,1fr))]">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex flex-col gap-2.5">
          <div className="harbor-loading aspect-video rounded-xl" />
          <div className="harbor-loading h-3 w-3/4 rounded-full" />
          <div className="harbor-loading h-2.5 w-2/5 rounded-full" />
        </div>
      ))}
    </div>
  );
}
