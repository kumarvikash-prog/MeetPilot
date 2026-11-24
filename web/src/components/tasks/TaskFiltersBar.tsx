import { useState, useEffect, useRef } from 'react';
import { X, ChevronDown, Check } from 'lucide-react';
import type { TaskPriority, TaskStatus } from '../../types/task.ts';
import type { TeamMember } from '../../types/workspace.ts';

interface TaskFiltersBarProps {
  status: TaskStatus | 'all';
  priority: TaskPriority | 'all';
  assignee: string; // 'all' | 'me' | userId
  teamMembers: TeamMember[];
  loadedCount: number;
  totalCount: number;
  onStatusChange: (status: TaskStatus | 'all') => void;
  onPriorityChange: (priority: TaskPriority | 'all') => void;
  onAssigneeChange: (assignee: string) => void;
  onResetFilters: () => void;
}

const STATUS_FILTER_OPTIONS: { value: TaskStatus | 'all'; label: string; dot?: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'todo', label: 'To do', dot: 'bg-slate-500' },
  { value: 'in_progress', label: 'In progress', dot: 'bg-indigo-600' },
  { value: 'completed', label: 'Completed', dot: 'bg-emerald-600' },
];

const PRIORITY_FILTER_OPTIONS: { value: TaskPriority | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

function PriorityBars({ priority }: { priority: TaskPriority | 'all' }) {
  if (priority === 'high') {
    return (
      <svg className="w-3.5 h-3.5 text-rose-600 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <rect x="2" y="10" width="3" height="4" rx="0.5" />
        <rect x="6.5" y="6" width="3" height="8" rx="0.5" />
        <rect x="11" y="2" width="3" height="12" rx="0.5" />
      </svg>
    );
  }
  if (priority === 'medium') {
    return (
      <svg className="w-3.5 h-3.5 text-amber-600 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <rect x="2" y="10" width="3" height="4" rx="0.5" />
        <rect x="6.5" y="6" width="3" height="8" rx="0.5" />
        <rect x="11" y="2" width="3" height="12" rx="0.5" className="opacity-25" />
      </svg>
    );
  }
  if (priority === 'low') {
    return (
      <svg className="w-3.5 h-3.5 text-slate-400 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <rect x="2" y="10" width="3" height="4" rx="0.5" />
        <rect x="6.5" y="6" width="3" height="8" rx="0.5" className="opacity-25" />
        <rect x="11" y="2" width="3" height="12" rx="0.5" className="opacity-25" />
      </svg>
    );
  }
  return (
    <svg className="w-3.5 h-3.5 text-slate-300 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <rect x="2" y="10" width="3" height="4" rx="0.5" />
      <rect x="6.5" y="6" width="3" height="8" rx="0.5" />
      <rect x="11" y="2" width="3" height="12" rx="0.5" />
    </svg>
  );
}

export function TaskFiltersBar({
  status,
  priority,
  assignee,
  teamMembers,
  loadedCount,
  totalCount,
  onStatusChange,
  onPriorityChange,
  onAssigneeChange,
  onResetFilters,
}: TaskFiltersBarProps) {
  const [statusOpen, setStatusOpen] = useState(false);
  const [priorityOpen, setPriorityOpen] = useState(false);
  const [assigneeOpen, setAssigneeOpen] = useState(false);

  const statusRef = useRef<HTMLDivElement>(null);
  const priorityRef = useRef<HTMLDivElement>(null);
  const assigneeRef = useRef<HTMLDivElement>(null);

  const isAssignedToMe = assignee === 'me';
  const hasActiveFilters = status !== 'all' || priority !== 'all' || assignee !== 'all';

  useEffect(() => {
    if (!statusOpen && !priorityOpen && !assigneeOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (statusRef.current && !statusRef.current.contains(target)) {
        setStatusOpen(false);
      }
      if (priorityRef.current && !priorityRef.current.contains(target)) {
        setPriorityOpen(false);
      }
      if (assigneeRef.current && !assigneeRef.current.contains(target)) {
        setAssigneeOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setStatusOpen(false);
        setPriorityOpen(false);
        setAssigneeOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [statusOpen, priorityOpen, assigneeOpen]);

  const handleToggleAssignedToMe = () => {
    if (isAssignedToMe) {
      onAssigneeChange('all');
    } else {
      onAssigneeChange('me');
    }
  };

  // Derive human-readable labels for triggers
  const activeStatusOption = STATUS_FILTER_OPTIONS.find((opt) => opt.value === status);
  const statusLabel = activeStatusOption ? activeStatusOption.label : 'All';

  const activePriorityOption = PRIORITY_FILTER_OPTIONS.find((opt) => opt.value === priority);
  const priorityLabel = activePriorityOption ? activePriorityOption.label : 'All';

  let assigneeLabel = 'Everyone';
  if (assignee === 'me') {
    assigneeLabel = 'Assigned to me';
  } else if (assignee !== 'all') {
    const matchedMember = teamMembers.find((m) => m.id === assignee);
    assigneeLabel = matchedMember ? matchedMember.displayName : 'Selected';
  }

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
      {/* Filter Controls */}
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Custom Status Dropdown */}
        <div ref={statusRef} className={`relative inline-block ${statusOpen ? 'z-30' : ''}`}>
          <button
            type="button"
            onClick={() => {
              setStatusOpen((v) => !v);
              setPriorityOpen(false);
              setAssigneeOpen(false);
            }}
            aria-haspopup="listbox"
            aria-expanded={statusOpen}
            aria-label="Filter by status"
            className={`h-8.5 text-xs font-medium pl-3 pr-2.5 py-1.5 rounded-lg border shadow-xs transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              status !== 'all'
                ? 'bg-indigo-50/50 border-indigo-300 text-indigo-700 font-semibold'
                : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
            }`}
          >
            <span>
              Status: <span className={status !== 'all' ? 'text-indigo-700' : 'text-slate-800 font-medium'}>{statusLabel}</span>
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${statusOpen ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>

          {statusOpen && (
            <div
              role="listbox"
              aria-label="Filter tasks by status"
              className="absolute left-0 top-full mt-1.5 min-w-[155px] bg-white rounded-xl shadow-lg border border-slate-200/90 py-1.5 z-30 animate-in fade-in zoom-in-95 duration-100 ease-out"
            >
              {STATUS_FILTER_OPTIONS.map((opt) => {
                const isSelected = status === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onStatusChange(opt.value);
                      setStatusOpen(false);
                    }}
                    className={`flex items-center justify-between w-full px-3 py-1.5 text-xs text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'font-semibold text-slate-900 bg-slate-100/70'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {opt.dot ? (
                        <span className={`w-1.5 h-1.5 rounded-full ${opt.dot}`} aria-hidden="true" />
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-300" aria-hidden="true" />
                      )}
                      <span>{opt.label}</span>
                    </span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0 ml-2" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Custom Priority Dropdown (After Status and Before Assignee) */}
        <div ref={priorityRef} className={`relative inline-block ${priorityOpen ? 'z-30' : ''}`}>
          <button
            type="button"
            onClick={() => {
              setPriorityOpen((v) => !v);
              setStatusOpen(false);
              setAssigneeOpen(false);
            }}
            aria-haspopup="listbox"
            aria-expanded={priorityOpen}
            aria-label="Filter by priority"
            className={`h-8.5 text-xs font-medium pl-3 pr-2.5 py-1.5 rounded-lg border shadow-xs transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              priority !== 'all'
                ? 'bg-indigo-50/50 border-indigo-300 text-indigo-700 font-semibold'
                : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
            }`}
          >
            <span>
              Priority:{' '}
              <span className={priority !== 'all' ? 'text-indigo-700' : 'text-slate-800 font-medium'}>
                {priorityLabel}
              </span>
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${priorityOpen ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>

          {priorityOpen && (
            <div
              role="listbox"
              aria-label="Filter tasks by priority"
              className="absolute left-0 top-full mt-1.5 min-w-[150px] bg-white rounded-xl shadow-lg border border-slate-200/90 py-1.5 z-30 animate-in fade-in zoom-in-95 duration-100 ease-out"
            >
              {PRIORITY_FILTER_OPTIONS.map((opt) => {
                const isSelected = priority === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onPriorityChange(opt.value);
                      setPriorityOpen(false);
                    }}
                    className={`flex items-center justify-between w-full px-3 py-1.5 text-xs text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'font-semibold text-slate-900 bg-slate-100/70'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <PriorityBars priority={opt.value} />
                      <span>{opt.label}</span>
                    </span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0 ml-2" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Custom Assignee Dropdown */}
        <div ref={assigneeRef} className={`relative inline-block ${assigneeOpen ? 'z-30' : ''}`}>
          <button
            type="button"
            onClick={() => {
              setAssigneeOpen((v) => !v);
              setStatusOpen(false);
              setPriorityOpen(false);
            }}
            aria-haspopup="listbox"
            aria-expanded={assigneeOpen}
            aria-label="Filter by assignee"
            className={`h-8.5 text-xs font-medium pl-3 pr-2.5 py-1.5 rounded-lg border shadow-xs transition-colors cursor-pointer inline-flex items-center gap-1.5 max-w-[210px] ${
              assignee !== 'all'
                ? 'bg-indigo-50/50 border-indigo-300 text-indigo-700 font-semibold'
                : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
            }`}
          >
            <span className="truncate">
              Assignee:{' '}
              <span className={assignee !== 'all' ? 'text-indigo-700 font-semibold' : 'text-slate-800 font-medium'}>
                {assigneeLabel}
              </span>
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${assigneeOpen ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>

          {assigneeOpen && (
            <div
              role="listbox"
              aria-label="Filter tasks by assignee"
              className="absolute left-0 top-full mt-1.5 min-w-[210px] max-w-[260px] bg-white rounded-xl shadow-lg border border-slate-200/90 py-1.5 z-30 max-h-72 overflow-y-auto animate-in fade-in zoom-in-95 duration-100 ease-out"
            >
              {/* Everyone */}
              <button
                type="button"
                role="option"
                aria-selected={assignee === 'all'}
                onClick={() => {
                  onAssigneeChange('all');
                  setAssigneeOpen(false);
                }}
                className={`flex items-center justify-between w-full px-3 py-1.5 text-xs text-left transition-colors cursor-pointer ${
                  assignee === 'all'
                    ? 'font-semibold text-slate-900 bg-slate-100/70'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>Everyone</span>
                {assignee === 'all' && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0 ml-2" />}
              </button>

              {/* Assigned to me */}
              <button
                type="button"
                role="option"
                aria-selected={assignee === 'me'}
                onClick={() => {
                  onAssigneeChange('me');
                  setAssigneeOpen(false);
                }}
                className={`flex items-center justify-between w-full px-3 py-1.5 text-xs text-left transition-colors cursor-pointer ${
                  assignee === 'me'
                    ? 'font-semibold text-slate-900 bg-slate-100/70'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>Assigned to me</span>
                {assignee === 'me' && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0 ml-2" />}
              </button>

              {teamMembers.length > 0 && (
                <>
                  <div className="my-1 border-t border-slate-100" />
                  <div className="px-3 py-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                    Team members
                  </div>
                  {teamMembers.map((member) => {
                    const isSelected = assignee === member.id;
                    const initials = member.displayName.slice(0, 2).toUpperCase();
                    return (
                      <button
                        key={member.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          onAssigneeChange(member.id);
                          setAssigneeOpen(false);
                        }}
                        className={`flex items-center justify-between w-full px-3 py-1.5 text-xs text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'font-semibold text-slate-900 bg-slate-100/70'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span className="w-5 h-5 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-semibold flex items-center justify-center shrink-0">
                            {initials}
                          </span>
                          <span className="truncate">
                            {member.displayName}
                            {member.role === 'owner' && (
                              <span className="text-[10px] text-slate-400 font-normal ml-1">(Owner)</span>
                            )}
                          </span>
                        </span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0 ml-2" />}
                      </button>
                    );
                  })}
                </>
              )}
            </div>
          )}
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
            className="h-8.5 inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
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