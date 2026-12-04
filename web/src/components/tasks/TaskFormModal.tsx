import { useState, useEffect, useRef, useMemo } from 'react';
import { X, Loader2, AlertCircle, CheckSquare } from 'lucide-react';
import { tasksApi } from '../../api/tasks.ts';
import { ApiClientError } from '../../api/client.ts';
import type { Task, TaskPriority, TaskStatus, CreateTaskInput, UpdateTaskInput } from '../../types/task.ts';
import type { TeamMember, TeamRole } from '../../types/workspace.ts';
import type { User } from '../../types/auth.ts';
import { SelectDropdown, type SelectDropdownOption } from '../meetings/SelectDropdown.tsx';
import { getAvatarColor } from './TaskRow.tsx';

interface TaskFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  task?: Task | null;
  teamMembers: TeamMember[];
  currentUser: User | null;
  currentRole: TeamRole | null;
  onClose: () => void;
  onSuccess: (task: Task) => void;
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

function PrioritySignalBars({ priority }: { priority: TaskPriority }) {
  if (priority === 'high') {
    return (
      <svg className="h-3.5 w-3.5 text-rose-600" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <rect x="2" y="10" width="3" height="4" rx="0.5" />
        <rect x="6.5" y="6" width="3" height="8" rx="0.5" />
        <rect x="11" y="2" width="3" height="12" rx="0.5" />
      </svg>
    );
  }
  if (priority === 'medium') {
    return (
      <svg className="h-3.5 w-3.5 text-amber-600" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <rect x="2" y="10" width="3" height="4" rx="0.5" />
        <rect x="6.5" y="6" width="3" height="8" rx="0.5" />
        <rect x="11" y="2" width="3" height="12" rx="0.5" className="opacity-25" />
      </svg>
    );
  }
  return (
    <svg className="h-3.5 w-3.5 text-slate-400" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <rect x="2" y="10" width="3" height="4" rx="0.5" />
      <rect x="6.5" y="6" width="3" height="8" rx="0.5" className="opacity-25" />
      <rect x="11" y="2" width="3" height="12" rx="0.5" className="opacity-25" />
    </svg>
  );
}

const STATUS_OPTIONS: ReadonlyArray<SelectDropdownOption<TaskStatus>> = [
  {
    value: 'todo',
    label: 'To do',
    leading: <span className="h-2 w-2 rounded-full bg-slate-400" aria-hidden="true" />,
  },
  {
    value: 'in_progress',
    label: 'In progress',
    leading: <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />,
  },
  {
    value: 'completed',
    label: 'Completed',
    leading: <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />,
  },
];

const PRIORITY_OPTIONS: ReadonlyArray<SelectDropdownOption<TaskPriority>> = [
  { value: 'low', label: 'Low', leading: <PrioritySignalBars priority="low" /> },
  { value: 'medium', label: 'Medium', leading: <PrioritySignalBars priority="medium" /> },
  { value: 'high', label: 'High', leading: <PrioritySignalBars priority="high" /> },
];

export function TaskFormModal({
  isOpen,
  mode,
  task,
  teamMembers,
  currentUser,
  currentRole,
  onClose,
  onSuccess,
}: TaskFormModalProps) {
  const isOwner = currentRole === 'owner';
  const isCreate = mode === 'create';

  // Form states
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assigneeUserId, setAssigneeUserId] = useState('');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  const titleInputRef = useRef<HTMLInputElement>(null);
  const prevIsOpenRef = useRef(false);
  const prevTaskIdRef = useRef<string | null>(null);

  // Populate form fields on initial open or task switch only (preserves user edits across re-renders or errors)
  useEffect(() => {
    const wasOpened = !prevIsOpenRef.current && isOpen;
    const taskChanged = task?.id !== prevTaskIdRef.current;
    prevIsOpenRef.current = isOpen;
    prevTaskIdRef.current = task?.id ?? null;

    if (!isOpen || (!wasOpened && !taskChanged)) return;

    setErrorMessage(null);
    setValidationErrors({});

    if (isCreate) {
      setTitle('');
      setDescription('');
      setStatus('todo');
      setPriority('medium');
      setDueDate('');

      // Owner defaults to self or first member; Member is strictly self
      if (isOwner) {
        setAssigneeUserId(currentUser?.id || teamMembers[0]?.id || '');
      } else {
        setAssigneeUserId(currentUser?.id || '');
      }
    } else if (task) {
      setTitle(task.title || '');
      setDescription(task.description || '');
      setAssigneeUserId(task.assigneeUserId || '');
      setStatus(task.status || 'todo');
      setPriority(task.priority || 'medium');
      setDueDate(task.dueDate || '');
    }
  }, [isOpen, isCreate, task, isOwner, currentUser?.id, teamMembers]);

  // Focus management: auto-focus title input when modal opens
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        titleInputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  const assigneeOptions = useMemo<ReadonlyArray<SelectDropdownOption<string>>>(
    () =>
      teamMembers.map((member) => ({
        value: member.id,
        label: `${member.displayName}${member.role === 'owner' ? ' (Owner)' : ''}${
          member.id === currentUser?.id ? ' — You' : ''
        }`,
        leading: (
          <span
            className={`inline-flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-semibold ${getAvatarColor(
              member.id,
            )}`}
            aria-hidden="true"
          >
            {getInitials(member.displayName, member.email)}
          </span>
        ),
      })),
    [teamMembers, currentUser?.id],
  );

  // Handle Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const validate = (): boolean => {
    const errors: Record<string, string> = {};

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      errors.title = 'Task title is required';
    } else if (trimmedTitle.length > 500) {
      errors.title = 'Task title cannot exceed 500 characters';
    }

    if (description && description.trim().length > 10000) {
      errors.description = 'Description cannot exceed 10000 characters';
    }

    if (!assigneeUserId) {
      errors.assigneeUserId = 'Assignee is required';
    }

    if (dueDate) {
      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!dateRegex.test(dueDate)) {
        errors.dueDate = 'Due date must be in YYYY-MM-DD format';
      }
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!validate()) {
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      if (isCreate) {
        const payload: CreateTaskInput = {
          title: title.trim(),
          description: description.trim() ? description.trim() : null,
          assigneeUserId: isOwner ? assigneeUserId : currentUser!.id,
          status,
          priority,
          dueDate: dueDate ? dueDate : null,
        };

        const res = await tasksApi.createTask(payload);
        const targetAssigneeId = isOwner ? assigneeUserId : currentUser!.id;
        const matchedMember = teamMembers.find((m) => m.id === targetAssigneeId);

        const enrichedTask: Task = {
          ...res.task,
          assignee: res.task.assignee || (matchedMember
            ? {
                id: matchedMember.id,
                displayName: matchedMember.displayName,
                email: matchedMember.email,
              }
            : currentUser && currentUser.id === targetAssigneeId
              ? {
                  id: currentUser.id,
                  displayName: currentUser.displayName,
                  email: currentUser.email,
                }
              : undefined),
        };

        onSuccess(enrichedTask);
        onClose();
      } else if (task) {
        const payload: UpdateTaskInput = {};

        if (title.trim() !== task.title) {
          payload.title = title.trim();
        }
        const currentDesc = task.description || '';
        const newDesc = description.trim();
        if (newDesc !== currentDesc) {
          payload.description = newDesc ? newDesc : null;
        }
        if (status !== task.status) {
          payload.status = status;
        }
        if (priority !== task.priority) {
          payload.priority = priority;
        }
        const currentDueDate = task.dueDate || '';
        if (dueDate !== currentDueDate) {
          payload.dueDate = dueDate ? dueDate : null;
        }

        // Only Owners can change assignee per permissions (§5.1, D4)
        if (isOwner && assigneeUserId !== task.assigneeUserId) {
          payload.assigneeUserId = assigneeUserId;
        }

        // Avoid empty PATCH requests
        if (Object.keys(payload).length === 0) {
          onClose();
          return;
        }

        const res = await tasksApi.updateTask(task.id, payload);
        const targetAssigneeId = isOwner && assigneeUserId ? assigneeUserId : task.assigneeUserId;
        const matchedMember = teamMembers.find((m) => m.id === targetAssigneeId);

        const enrichedTask: Task = {
          ...res.task,
          assignee: res.task.assignee || (matchedMember
            ? {
                id: matchedMember.id,
                displayName: matchedMember.displayName,
                email: matchedMember.email,
              }
            : task.assignee),
        };

        onSuccess(enrichedTask);
        onClose();
      }
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else if (err instanceof Error) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('An unexpected error occurred. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Find the assignee details for display when selector is locked
  const lockedAssigneeMember = isCreate
    ? teamMembers.find((m) => m.id === currentUser?.id)
    : teamMembers.find((m) => m.id === task?.assigneeUserId);

  const lockedDisplayName = isCreate
    ? currentUser?.displayName || 'You'
    : task?.assignee?.displayName || lockedAssigneeMember?.displayName || 'Assigned member';

  const lockedEmail = isCreate
    ? currentUser?.email
    : task?.assignee?.email || lockedAssigneeMember?.email;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150 motion-reduce:transition-none"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-form-modal-title"
        className="bg-white border border-slate-200 rounded-xl shadow-lg w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150 ease-out flex flex-col max-h-[90vh] motion-reduce:transition-none"
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200/90 bg-slate-50/60 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <CheckSquare className="w-4 h-4" />
            </div>
            <div>
              <h2 id="task-form-modal-title" className="text-sm font-semibold text-slate-900">
                {isCreate ? 'Create Task' : 'Edit Task'}
              </h2>
              <p className="text-[11px] text-slate-500">
                {isCreate ? 'Add a new action item to your team workspace' : 'Update task details and assignments'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close dialog"
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          {errorMessage && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 flex items-start gap-2.5 text-xs text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Title */}
          <div>
            <label htmlFor="task-title-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Title <span className="text-rose-500">*</span>
            </label>
            <input
              ref={titleInputRef}
              id="task-title-input"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (validationErrors.title) {
                  setValidationErrors((prev) => ({ ...prev, title: '' }));
                }
              }}
              placeholder="e.g., Finalize API authentication flow"
              maxLength={500}
              disabled={isSubmitting}
              className={`w-full h-9 px-3 rounded-lg border text-xs bg-white text-slate-900 placeholder:text-slate-400 shadow-2xs transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                validationErrors.title
                  ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-200'
                  : 'border-slate-200 focus:border-indigo-500'
              }`}
            />
            {validationErrors.title && (
              <p className="mt-1 text-[11px] text-rose-600 font-medium">{validationErrors.title}</p>
            )}
          </div>

          {/* Description */}
          <div>
            <label htmlFor="task-desc-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Description <span className="text-slate-400 font-normal lowercase">(optional)</span>
            </label>
            <textarea
              id="task-desc-input"
              rows={3}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (validationErrors.description) {
                  setValidationErrors((prev) => ({ ...prev, description: '' }));
                }
              }}
              placeholder="Add additional context, notes, or subtasks..."
              maxLength={10000}
              disabled={isSubmitting}
              className={`w-full p-3 rounded-lg border text-xs bg-white text-slate-900 placeholder:text-slate-400 shadow-2xs transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                validationErrors.description
                  ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-200'
                  : 'border-slate-200 focus:border-indigo-500'
              }`}
            />
            {validationErrors.description && (
              <p className="mt-1 text-[11px] text-rose-600 font-medium">{validationErrors.description}</p>
            )}
          </div>

          {/* Assignee Selection (Role-Gated per §5.1) */}
          <div>
            <label
              id="task-assignee-label"
              htmlFor="task-assignee-select"
              className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1"
            >
              Assignee <span className="text-rose-500">*</span>
            </label>

            {isOwner ? (
              <div>
                <SelectDropdown
                  id="task-assignee-select"
                  labelId="task-assignee-label"
                  value={assigneeUserId}
                  options={assigneeOptions}
                  onChange={setAssigneeUserId}
                  disabled={isSubmitting}
                  placeholder="Select assignee"
                  describedById="task-assignee-hint"
                />
                <p id="task-assignee-hint" className="mt-1 text-[11px] text-slate-500">
                  Owners can assign tasks to any member of this team.
                </p>
              </div>
            ) : (
              <div className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 bg-slate-50/80">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-semibold flex items-center justify-center border border-indigo-200">
                    {getInitials(lockedDisplayName, lockedEmail)}
                  </div>
                  <div>
                    <span className="text-xs font-medium text-slate-800">{lockedDisplayName}</span>
                    <span className="text-[10px] text-slate-500 block">
                      {isCreate
                        ? 'Tasks you create are automatically assigned to you'
                        : 'Only team owners can reassign tasks'}
                    </span>
                  </div>
                </div>
                <span className="text-[10px] font-medium text-slate-500 bg-slate-200/70 px-1.5 py-0.5 rounded">
                  Locked
                </span>
              </div>
            )}
          </div>

          {/* Two-column Status & Priority */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Status */}
            <div>
              <label
                id="task-status-label"
                htmlFor="task-status-select"
                className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1"
              >
                Status
              </label>
              <SelectDropdown
                id="task-status-select"
                labelId="task-status-label"
                value={status}
                options={STATUS_OPTIONS}
                onChange={setStatus}
                disabled={isSubmitting}
              />
            </div>

            {/* Priority */}
            <div>
              <label
                id="task-priority-label"
                htmlFor="task-priority-select"
                className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1"
              >
                Priority
              </label>
              <SelectDropdown
                id="task-priority-select"
                labelId="task-priority-label"
                value={priority}
                options={PRIORITY_OPTIONS}
                onChange={setPriority}
                disabled={isSubmitting}
              />
            </div>
          </div>

          {/* Due Date */}
          <div>
            <label htmlFor="task-due-date-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
              Due Date <span className="text-slate-400 font-normal lowercase">(optional)</span>
            </label>
            <input
              id="task-due-date-input"
              type="date"
              value={dueDate}
              onChange={(e) => {
                setDueDate(e.target.value);
                if (validationErrors.dueDate) {
                  setValidationErrors((prev) => ({ ...prev, dueDate: '' }));
                }
              }}
              disabled={isSubmitting}
              className={`w-full h-9 px-3 rounded-lg border text-xs bg-white text-slate-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors ${
                validationErrors.dueDate
                  ? 'border-rose-300 focus:border-rose-500'
                  : 'border-slate-200 focus:border-indigo-500'
              }`}
            />
            {validationErrors.dueDate && (
              <p className="mt-1 text-[11px] text-rose-600 font-medium">{validationErrors.dueDate}</p>
            )}
          </div>
        </form>

        {/* Modal Footer Actions */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/60 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 active:scale-[0.98] transition-all shadow-xs disabled:opacity-50"
          >
            {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{isCreate ? 'Create task' : 'Save changes'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
