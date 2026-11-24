import { X } from 'lucide-react';
import type { TaskStatus } from '../../types/task.ts';
import type { TeamMember } from '../../types/workspace.ts';

interface TaskFiltersBarProps {
  status: TaskStatus | 'all';
  assignee: string; // 'all' | 'me' | userId
  teamMembers: TeamMember[];
  loadedCount: number;
  totalCount: number;
  onStatusChange: (status: TaskStatus | 'all') => void;
  onAssigneeChange: (assignee: string) => void;
  onResetFilters: () => void;
}

export function TaskFiltersBar({
  status,
  assignee,
  teamMembers,
  loadedCount,
  totalCount,
  onStatusChange,
  onAssigneeChange,
  onResetFilters,
}: TaskFiltersBarProps) {
  const isAssignedToMe = assignee === 'me';
  const hasActiveFilters = status !== 'all' || assignee !== 'all';

  const handleToggleAssignedToMe = () => {
    if (isAssignedToMe) {
      onAssigneeChange('all');
    } else {
      onAssigneeChange('me');
    }
  };

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
      {/* Filter Controls */}
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Status Dropdown */}
        <div className="relative inline-block">
          <label htmlFor="task-status-filter" className="sr-only">
            Filter by status
          </label>
          <select
            id="task-status-filter"
            value={status}
            onChange={(e) => onStatusChange(e.target.value as TaskStatus | 'all')}
            className="h-8.5 text-xs font-medium bg-white text-slate-700 pl-3 pr-8 py-1.5 rounded-lg border border-slate-200 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 shadow-xs transition-colors cursor-pointer"
          >
            <option value="all">Status: All</option>
            <option value="todo">Status: To do</option>
            <option value="in_progress">Status: In progress</option>
            <option value="completed">Status: Completed</option>
          </select>
        </div>

        {/* Assignee Dropdown */}
        <div className="relative inline-block">
          <label htmlFor="task-assignee-filter" className="sr-only">
            Filter by assignee
          </label>
          <select
            id="task-assignee-filter"
            value={assignee}
            onChange={(e) => onAssigneeChange(e.target.value)}
            className="h-8.5 text-xs font-medium bg-white text-slate-700 pl-3 pr-8 py-1.5 rounded-lg border border-slate-200 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 shadow-xs transition-colors cursor-pointer max-w-[200px] truncate"
          >
            <option value="all">Assignee: Everyone</option>
            <option value="me">Assignee: Assigned to me</option>
            {teamMembers.length > 0 && (
              <optgroup label="Team members">
                {teamMembers.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.displayName} {member.role === 'owner' ? '(Owner)' : ''}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>

        {/* Quick Toggle: Assigned to me */}
        <button
          type="button"
          onClick={handleToggleAssignedToMe}
          className={`h-8.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-all active:scale-[0.98] ${
            isAssignedToMe
              ? 'bg-indigo-50 border-indigo-300 text-indigo-700 font-semibold shadow-xs'
              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 shadow-xs'
          }`}
        >
          Assigned to me
        </button>

        {/* Reset Filter Button */}
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="h-8.5 inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            <span>Reset filters</span>
          </button>
        )}
      </div>

      {/* Item Counter */}
      <div className="text-xs text-slate-500 font-medium self-end sm:self-auto">
        Showing <span className="font-semibold text-slate-800">{loadedCount}</span> of{' '}
        <span className="font-semibold text-slate-800">{totalCount}</span> tasks
      </div>
    </div>
  );
}
