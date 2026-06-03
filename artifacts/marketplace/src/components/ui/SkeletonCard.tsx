export function SkeletonCard() {
  return (
    <div className="bg-white dark:bg-card rounded-2xl overflow-hidden shadow-sm border border-border">
      <div className="aspect-square shimmer" />
      <div className="p-3 space-y-2">
        <div className="h-4 shimmer rounded-lg w-full" />
        <div className="h-4 shimmer rounded-lg w-3/4" />
        <div className="h-5 shimmer rounded-lg w-1/2" />
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 shimmer rounded-full" />
          <div className="h-3 shimmer rounded-lg w-24" />
        </div>
      </div>
    </div>
  );
}

export function SkeletonList({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 p-3 bg-white dark:bg-card rounded-2xl border border-border">
          <div className="w-12 h-12 shimmer rounded-full flex-shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-4 shimmer rounded-lg w-3/4" />
            <div className="h-3 shimmer rounded-lg w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SkeletonProfile() {
  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center gap-4">
        <div className="w-20 h-20 shimmer rounded-full" />
        <div className="flex-1 space-y-2">
          <div className="h-5 shimmer rounded-lg w-40" />
          <div className="h-4 shimmer rounded-lg w-28" />
        </div>
      </div>
      <div className="h-10 shimmer rounded-xl" />
    </div>
  );
}
