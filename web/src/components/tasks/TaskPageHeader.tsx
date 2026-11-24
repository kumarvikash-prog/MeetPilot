import { Plus } from 'lucide-react';
import type { TeamRole } from '../../types/workspace.ts';

interface TaskPageHeaderProps {
  role: TeamRole | null;
  onCreateTask: () => void;
}

export function TaskPageHeader({ role, onCreateTask }: TaskPageHeaderProps) {
  const isOwner = role === 'owner';
  const roleHelpText = isOwner
    ? 'Owners can create and assign tasks to any team member.'
    : 'Members can create tasks assigned to themselves.';

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Tasks</h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
          Manage action items from your meetings and your own work.
        </p>
      </div>

      <button
        type="button"
        onClick={onCreateTask}
        title={roleHelpText}
        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 active:scale-[0.98] transition-all self-start sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
      >
        <Plus className="w-4 h-4" />
        <span>Create task</span>
      </button>
    </div>
  );
}
