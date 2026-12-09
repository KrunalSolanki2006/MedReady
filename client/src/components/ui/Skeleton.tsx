export function SkeletonBlock({ className = 'h-4 w-full' }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-subtle ${className}`} aria-hidden="true" />;
}

export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="bg-surface border border-border rounded-md overflow-hidden" aria-busy="true">
      <div className="p-4 border-b border-border flex gap-4">
        {Array.from({ length: cols }).map((_, idx) => (
          <SkeletonBlock key={idx} className="h-3.5 flex-1" />
        ))}
      </div>
      <div className="divide-y divide-border">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div key={rIdx} className="p-4 flex gap-4">
            {Array.from({ length: cols }).map((_, cIdx) => (
              <SkeletonBlock key={cIdx} className="h-3.5 flex-1" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
