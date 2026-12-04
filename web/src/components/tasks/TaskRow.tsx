import { useState, useEffect, useRef } from 'react';
import { Check, Pencil, Trash2, ChevronDown } from 'lucide-react';
import type { Task, TaskPriority, TaskStatus } from '../../types/task.ts';
import type { TeamMember, TeamRole } from '../../types/workspace.ts';

interface TaskRowProps {
  task: Task;
  teamMembers?: TeamMember[];
  currentUserId?: string;
  currentRole?: TeamRole | null;
  isHighlighted?: boolean;
  onEdit?: (task: Task) => void;
  onDelete?: (task: Task) => void;
  onStatusChange?: (task: Task, newStatus: TaskStatus) => void;
}

function getInitials(name?: string, email?: string): string {
  if (name && name.trim()) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  if (email) {
    return email.slice(0, 2).toUpperCase();
  }
  return '??';
}

export function getAvatarColor(identifier: string): string {
  const colors = [
    'bg-emerald-100 text-emerald-800 border-emerald-200',
    'bg-pink-100 text-pink-800 border-pink-200',
    'bg-indigo-100 text-indigo-800 border-indigo-200',
    'bg-amber-100 text-amber-800 border-amber-200',
    'bg-cyan-100 text-cyan-800 border-cyan-200',
    'bg-violet-100 text-violet-800 border-violet-200',
  ];
  let hash = 0;
  for (let i = 0; i < identifier.length; i++) {
    hash = identifier.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

export function formatDueDate(dueDateStr: string | null, status: TaskStatus): { text: string; className: string } {
  if (!dueDateStr) {
    return { text: '—', className: 'text-slate-400' };
  }

  // Parse YYYY-MM-DD in local time
  const [year, month, day] = dueDateStr.split('-').map(Number);
  const dueDate = new Date(year, month - 1, day);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const formattedMonthDay = `${months[dueDate.getMonth()]} ${dueDate.getDate()}`;

  if (status === 'completed') {
    return { text: `Done ${formattedMonthDay}`, className: 'text-slate-400' };
  }

  if (dueDate < today) {
    return { text: formattedMonthDay, className: 'text-rose-600 font-semibold' };
  }

  if (dueDate.getTime() === today.getTime()) {
    return { text: 'Today', className: 'text-amber-700 font-semibold' };
  }

  if (dueDate.getTime() === tomorrow.getTime()) {
    return { text: 'Tomorrow', className: 'text-indigo-700 font-medium' };
  }

  return { text: formattedMonthDay, className: 'text-slate-600' };
}

export function PriorityIndicator({ priority }: { priority: TaskPriority }) {
  if (priority === 'high') {
    return (
      <div className="inline-flex items-center gap-1.5 text-rose-600 text-xs font-medium">
        <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <rect x="2" y="10" width="3" height="4" rx="0.5" />
          <rect x="6.5" y="6" width="3" height="8" rx="0.5" />
          <rect x="11" y="2" width="3" height="12" rx="0.5" />
        </svg>
        <span>High</span>
      </div>
    );
  }

  if (priority === 'medium') {
    return (
      <div className="inline-flex items-center gap-1.5 text-amber-600 text-xs font-medium">
        <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <rect x="2" y="10" width="3" height="4" rx="0.5" />
          <rect x="6.5" y="6" width="3" height="8" rx="0.5" />
          <rect x="11" y="2" width="3" height="12" rx="0.5" className="opacity-25" />
        </svg>
        <span>Medium</span>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5 text-slate-400 text-xs font-medium">
      <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <rect x="2" y="10" width="3" height="4" rx="0.5" />
        <rect x="6.5" y="6" width="3" height="8" rx="0.5" className="opacity-25" />
        <rect x="11" y="2" width="3" height="12" rx="0.5" className="opacity-25" />
      </svg>
      <span>Low</span>
    </div>
  );
}

const STATUS_OPTIONS: { value: TaskStatus; label: string; dot: string }[] = [
  { value: 'todo', label: 'To do', dot: 'bg-slate-500' },
  { value: 'in_progress', label: 'In progress', dot: 'bg-indigo-600' },
  { value: 'completed', label: 'Completed', dot: 'bg-emerald-600' },
];

interface StatusBadgeProps {
  taskId: string;
  status: TaskStatus;
  canEdit?: boolean;
  onStatusChange?: (newStatus: TaskStatus) => void;
}

function StatusBadge({ taskId: _taskId, status, canEdit, onStatusChange }: StatusBadgeProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const getBadgeStyle = (s: TaskStatus) => {
    if (s === 'completed') {
      return {
        pill: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100/60',
        dot: 'bg-emerald-600',
        label: 'Completed',
      };
    }
    if (s === 'in_progress') {
      return {
        pill: 'bg-indigo-50 text-indigo-700 border-indigo-200/80 hover:bg-indigo-100/60',
        dot: 'bg-indigo-600',
        label: 'In progress',
      };
    }
    return {
      pill: 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200/60',
      dot: 'bg-slate-500',
      label: 'To do',
    };
  };

  const current = getBadgeStyle(status);

  if (!canEdit || !onStatusChange) {
    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${current.pill}`}>
        <span className={`w-1.5 h-1.5 rounded-full ${current.dot}`} aria-hidden="true" />
        <span>{current.label}</span>
      </span>
    );
  }

  return (
    <div ref={dropdownRef} className={`relative inline-block ${isOpen ? 'z-30' : ''}`}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label="Change status"
        className={`inline-flex items-center gap-1.5 pl-2.5 pr-2 py-0.5 rounded-full text-xs font-medium border transition-all cursor-pointer whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-indigo-500/20 active:scale-[0.98] ${current.pill}`}
      >
        <span className={`w-1.5 h-1.5 rounded-full ${current.dot}`} aria-hidden="true" />
        <span>{current.label}</span>
        <ChevronDown
          className={`w-3 h-3 opacity-60 ml-0.5 shrink-0 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label="Select task status"
          className="absolute left-0 top-full mt-1.5 w-36 bg-white rounded-xl shadow-lg border border-slate-200/90 py-1 z-30 animate-in fade-in zoom-in-95 duration-100 ease-out"
        >
          {STATUS_OPTIONS.map((opt) => {
            const isSelected = opt.value === status;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onStatusChange(opt.value);
                  setIsOpen(false);
                }}
                className={`flex items-center justify-between w-full px-2.5 py-1.5 text-xs text-left transition-colors cursor-pointer rounded-lg ${
                  isSelected
                    ? 'font-semibold text-slate-900 bg-slate-100/70'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className={`w-1.5 h-1.5 rounded-full ${opt.dot}`} aria-hidden="true" />
                  <span>{opt.label}</span>
                </span>
                {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600 shrink-0 ml-1" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function TaskRow({
  task,
  teamMembers,
  currentUserId,
  currentRole,
  isHighlighted = false,
  onEdit,
  onDelete,
  onStatusChange,
}: TaskRowProps) {
  const isCompleted = task.status === 'completed';
  const matchedMember = teamMembers?.find((m) => m.id === task.assigneeUserId);
  const assigneeName = task.assignee?.displayName || matchedMember?.displayName || 'Unassigned';
  const assigneeInitials = getInitials(
    task.assignee?.displayName || matchedMember?.displayName,
    task.assignee?.email || matchedMember?.email,
  );
  const avatarColorClass = getAvatarColor(task.assigneeUserId || task.id);
  const dueDateInfo = formatDueDate(task.dueDate, task.status);

  // Permission guards per §5.1 & D4, D5
  const canEdit = currentRole === 'owner' || task.assigneeUserId === currentUserId;
  const canDelete =
    currentRole === 'owner' ||
    (task.creatorUserId === currentUserId && task.assigneeUserId === currentUserId);

  const handleCheckboxClick = () => {
    if (canEdit && onStatusChange) {
      onStatusChange(task, isCompleted ? 'todo' : 'completed');
    }
  };

  return (
    <div
      className={`group px-4 py-3 sm:px-6 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 ${
        isHighlighted
          ? 'bg-indigo-50/45 ring-1 ring-inset ring-indigo-300'
          : isCompleted
            ? 'bg-slate-50/30'
            : 'bg-white'
      }`}
    >
      {/* Title & Checkbox */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={handleCheckboxClick}
          disabled={!canEdit}
          aria-label={isCompleted ? 'Mark as to do' : 'Mark as completed'}
          title={canEdit ? (isCompleted ? 'Mark as to do' : 'Mark as completed') : 'Only assignees or owners can update task status'}
          className={`w-[18px] h-[18px] rounded-[5px] border flex items-center justify-center shrink-0 transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500/20 ${
            isCompleted
              ? 'bg-indigo-600 border-indigo-600 text-white shadow-2xs'
              : canEdit
                ? 'border-slate-300 bg-white hover:border-indigo-500 hover:bg-indigo-50/20 cursor-pointer shadow-2xs'
                : 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
          }`}
        >
          {isCompleted ? (
            <Check className="w-3 h-3 stroke-[2.5]" />
          ) : canEdit ? (
            <Check className="w-3 h-3 text-indigo-400 opacity-0 group-hover:opacity-40 transition-opacity stroke-[2.5]" />
          ) : null}
        </button>

        <span
          className={`text-xs sm:text-sm font-medium truncate ${
            isCompleted ? 'text-slate-400 line-through' : 'text-slate-800'
          }`}
          title={task.title}
        >
          {task.title}
        </span>
      </div>

      {/* Metadata Columns */}
      <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-5 shrink-0 pl-7.5 sm:pl-0">
        {/* Status */}
        <div className="w-32 shrink-0 flex items-center">
          <StatusBadge
            taskId={task.id}
            status={task.status}
            canEdit={canEdit}
            onStatusChange={(newStatus) => onStatusChange?.(task, newStatus)}
          />
        </div>

        {/* Priority */}
        <div className="w-20 shrink-0 flex items-center">
          <PriorityIndicator priority={task.priority} />
        </div>

        {/* Assignee */}
        <div className="w-36 shrink-0 flex items-center gap-2">
          <div
            className={`w-6 h-6 rounded-full border text-[10px] font-semibold flex items-center justify-center shrink-0 ${avatarColorClass}`}
            title={assigneeName}
          >
            {assigneeInitials}
          </div>
          <span className="text-xs text-slate-700 font-medium truncate max-w-[100px]" title={assigneeName}>
            {assigneeName}
          </span>
        </div>

        {/* Due Date */}
        <div className="w-20 shrink-0 text-left">
          <span className={`text-xs ${dueDateInfo.className}`}>{dueDateInfo.text}</span>
        </div>

        {/* Action Buttons (Always visible) */}
        <div className="w-14 shrink-0 flex items-center justify-end gap-1">
          {canEdit ? (
            <button
              type="button"
              onClick={() => onEdit?.(task)}
              aria-label={`Edit ${task.title}`}
              title="Edit task"
              className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled
              aria-label="Cannot edit task"
              title="Only assignees or owners can edit this task"
              className="p-1 rounded-md text-slate-300 opacity-30 cursor-not-allowed"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}

          {canDelete ? (
            <button
              type="button"
              onClick={() => onDelete?.(task)}
              aria-label={`Delete ${task.title}`}
              title="Delete task"
              className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled
              aria-label="Cannot delete task"
              title="Only task creators (while assigned) or owners can delete this task"
              className="p-1 rounded-md text-slate-300 opacity-30 cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
