import type { Task, TaskStatus } from '../../types/task.ts';
import type { TeamMember, TeamRole } from '../../types/workspace.ts';
import { TaskRow } from './TaskRow.tsx';

interface TaskListProps {
  tasks: Task[];
  total: number;
  teamMembers?: TeamMember[];
  currentUserId?: string;
  currentRole?: TeamRole | null;
  highlightedTaskId?: string | null;
  onEdit?: (task: Task) => void;
  onDelete?: (task: Task) => void;
  onStatusChange?: (task: Task, newStatus: TaskStatus) => void;
}

export function TaskList({
  tasks,
  total,
  teamMembers,
  currentUserId,
  currentRole,
  highlightedTaskId,
  onEdit,
  onDelete,
  onStatusChange,
}: TaskListProps) {
  return (
    <div className="rounded-xl border border-slate-200/90 bg-white shadow-xs">
      {/* Table Column Headers (Hidden on small mobile screens) */}
      <div className="hidden sm:flex items-center justify-between px-6 py-2.5 bg-slate-50/75 rounded-t-xl border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
        <div className="flex-1">Task</div>
        <div className="flex items-center gap-5 shrink-0">
          <div className="w-32 text-left">Status</div>
          <div className="w-20 text-left">Priority</div>
          <div className="w-36 text-left">Assignee</div>
          <div className="w-20 text-left">Due</div>
          <div className="w-14 text-right">Actions</div>
        </div>
      </div>

      {/* Task Rows */}
      <div className="divide-y divide-slate-100">
        {tasks.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            teamMembers={teamMembers}
            currentUserId={currentUserId}
            currentRole={currentRole}
            isHighlighted={highlightedTaskId === task.id}
            onEdit={onEdit}
            onDelete={onDelete}
            onStatusChange={onStatusChange}
          />
        ))}
      </div>

      {/* Table Footer with Permission Notice */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between px-4 sm:px-6 py-3 bg-slate-50/50 rounded-b-xl border-t border-slate-100 text-xs text-slate-500 gap-2">
        <div>
          Showing {tasks.length} of {total} total tasks
        </div>
        <div className="text-[11px] text-slate-400">
          Owners can edit and delete members&apos; tasks
        </div>
      </div>
    </div>
  );
}
