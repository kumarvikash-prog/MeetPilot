import { Check } from 'lucide-react';
import type { Task, TaskPriority, TaskStatus } from '../../types/task.ts';

interface TaskRowProps {
  task: Task;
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

function getAvatarColor(identifier: string): string {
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

function formatDueDate(dueDateStr: string | null, status: TaskStatus): { text: string; className: string } {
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

function PriorityIndicator({ priority }: { priority: TaskPriority }) {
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

function StatusBadge({ status }: { status: TaskStatus }) {
  if (status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
        <span>Completed</span>
      </span>
    );
  }

  if (status === 'in_progress') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200/80">
        <span className="w-1.5 h-1.5 rounded-full bg-indigo-600" aria-hidden="true" />
        <span>In progress</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
      <span className="w-1.5 h-1.5 rounded-full bg-slate-500" aria-hidden="true" />
      <span>To do</span>
    </span>
  );
}

export function TaskRow({ task }: TaskRowProps) {
  const isCompleted = task.status === 'completed';
  const assigneeName = task.assignee?.displayName || 'Unassigned';
  const assigneeInitials = getInitials(task.assignee?.displayName, task.assignee?.email);
  const avatarColorClass = getAvatarColor(task.assigneeUserId || task.id);
  const dueDateInfo = formatDueDate(task.dueDate, task.status);

  return (
    <div
      className={`group px-4 py-3 sm:px-6 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 ${
        isCompleted ? 'bg-slate-50/30' : 'bg-white'
      }`}
    >
      {/* Title & Checkbox */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div
          className={`w-4.5 h-4.5 rounded border flex items-center justify-center shrink-0 transition-colors ${
            isCompleted
              ? 'bg-indigo-600 border-indigo-600 text-white'
              : 'border-slate-300 bg-white group-hover:border-slate-400'
          }`}
          aria-hidden="true"
        >
          {isCompleted && <Check className="w-3 h-3 stroke-[3]" />}
        </div>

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
      <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-6 shrink-0 pl-7.5 sm:pl-0">
        {/* Status */}
        <div className="w-28 shrink-0 flex items-center">
          <StatusBadge status={task.status} />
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
        <div className="w-24 shrink-0 text-right sm:text-left">
          <span className={`text-xs ${dueDateInfo.className}`}>{dueDateInfo.text}</span>
        </div>
      </div>
    </div>
  );
}
