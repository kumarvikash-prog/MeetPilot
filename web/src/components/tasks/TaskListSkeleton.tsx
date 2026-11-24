export function TaskListSkeleton() {
  return (
    <div className="rounded-xl border border-slate-200/90 bg-white shadow-xs overflow-hidden divide-y divide-slate-100">
      {/* Header Skeleton */}
      <div className="hidden sm:flex items-center justify-between px-6 py-3 bg-slate-50/75 border-b border-slate-200/80">
        <div className="h-3 w-16 bg-slate-200 rounded animate-pulse" />
        <div className="flex items-center gap-6 shrink-0">
          <div className="h-3 w-16 bg-slate-200 rounded animate-pulse" />
          <div className="h-3 w-14 bg-slate-200 rounded animate-pulse" />
          <div className="h-3 w-20 bg-slate-200 rounded animate-pulse" />
          <div className="h-3 w-12 bg-slate-200 rounded animate-pulse" />
        </div>
      </div>

      {/* Row Skeletons */}
      {[1, 2, 3, 4, 5].map((index) => (
        <div key={index} className="px-4 py-3.5 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1">
            <div className="w-4 h-4 rounded bg-slate-200 animate-pulse shrink-0" />
            <div
              className="h-3.5 bg-slate-200 rounded animate-pulse"
              style={{ width: `${40 + (index * 11) % 35}%` }}
            />
          </div>

          <div className="flex items-center gap-6 shrink-0">
            <div className="w-20 h-5 bg-slate-200 rounded-full animate-pulse" />
            <div className="w-14 h-4 bg-slate-200 rounded animate-pulse hidden sm:block" />
            <div className="w-28 flex items-center gap-2 hidden sm:flex">
              <div className="w-6 h-6 rounded-full bg-slate-200 animate-pulse shrink-0" />
              <div className="h-3 w-16 bg-slate-200 rounded animate-pulse" />
            </div>
            <div className="w-14 h-3.5 bg-slate-200 rounded animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}
