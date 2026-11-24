import { CheckSquare, Filter, Plus } from 'lucide-react';

interface TaskEmptyStateProps {
  isFiltered: boolean;
  onResetFilters?: () => void;
  onCreateTask?: () => void;
}

export function TaskEmptyState({ isFiltered, onResetFilters, onCreateTask }: TaskEmptyStateProps) {
  if (isFiltered) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <Filter className="w-6 h-6" />
        </div>
        <h3 className="mt-3 text-sm font-semibold text-slate-900">No tasks match your filters</h3>
        <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
          We couldn&apos;t find any tasks matching your selected status or assignee filters.
        </p>
        {onResetFilters && (
          <div className="mt-4">
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition-colors"
            >
              Clear all filters
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center shadow-xs">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
        <CheckSquare className="w-6 h-6" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-slate-900">No tasks created yet</h3>
      <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
        Tasks will appear here when you approve candidate action items from meetings or create manual tasks.
      </p>
      {onCreateTask && (
        <div className="mt-4">
          <button
            type="button"
            onClick={onCreateTask}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create first task</span>
          </button>
        </div>
      )}
    </div>
  );
}
