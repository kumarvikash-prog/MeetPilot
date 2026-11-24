export function TaskListSkeleton() {
  return (
    <div className="rounded-xl border border-slate-200/90 bg-white shadow-xs overflow-hidden divide-y divide-slate-100">
      {/* Header Skeleton */}
      <div className="hidden sm:flex items-center justify-between px-6 py-2.5 bg-slate-50/75 border-b border-slate-200/80">
        <div className="h-3 w-16 bg-slate-200 rounded animate-pulse" />
        <div className="flex items-center gap-5 shrink-0">
          <div className="h-3 w-32 bg-slate-200 rounded animate-pulse" />
          <div className="h-3 w-20 bg-slate-200 rounded animate-pulse" />
          <div className="h-3 w-36 bg-slate-200 rounded animate-pulse" />
          <div className="h-3 w-20 bg-slate-200 rounded animate-pulse" />
          <div className="h-3 w-14 bg-slate-200 rounded animate-pulse" />
        </div>
      </div>

      {/* Row Skeletons */}
      {[1, 2, 3, 4, 5].map((index) => (
        <div key={index} className="px-4 py-3.5 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1">
            <div className="w-4.5 h-4.5 rounded border border-slate-200 bg-slate-100 animate-pulse shrink-0" />
            <div
              className="h-3.5 bg-slate-200 rounded animate-pulse"
              style={{ width: `${35 + (index * 13) % 40}%` }}
            />
          </div>

          <div className="flex items-center gap-5 shrink-0">
            <div className="w-32 flex items-center">
              <div className="w-20 h-5 bg-slate-200 rounded-full animate-pulse" />
            </div>
            <div className="w-20 hidden sm:block">
              <div className="w-14 h-4 bg-slate-200 rounded animate-pulse" />
            </div>
            <div className="w-36 hidden sm:flex items-center gap-2">
              <div className="w-6 h-6 rounded-full bg-slate-200 animate-pulse shrink-0" />
              <div className="h-3 w-16 bg-slate-200 rounded animate-pulse" />
            </div>
            <div className="w-20">
              <div className="w-14 h-3.5 bg-slate-200 rounded animate-pulse" />
            </div>
            <div className="w-14 flex justify-end gap-1">
              <div className="w-5 h-5 bg-slate-100 rounded animate-pulse" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
