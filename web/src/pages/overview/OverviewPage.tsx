import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileText,
  ListTodo,
  CheckCircle2,
  Clock,
  Plus,
  Upload,
  ChevronRight,
  Check,
  Loader2,
  AlertCircle,
  RotateCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { overviewApi } from '../../api/overview.ts';
import { tasksApi } from '../../api/tasks.ts';
import { meetingsApi } from '../../api/meetings.ts';
import type { OverviewResponse, OverviewTask } from '../../types/overview.ts';
import type { TeamMember } from '../../types/workspace.ts';
import type { MeetingUploadResponse } from '../../types/meeting.ts';
import {
  PriorityIndicator,
  formatDueDate,
  getAvatarColor,
} from '../../components/tasks/TaskRow.tsx';
import { TaskFormModal } from '../../components/tasks/TaskFormModal.tsx';
import { MeetingStatusBadge } from '../../components/meetings/MeetingStatusBadge.tsx';
import { UploadTranscriptPanel } from '../../components/meetings/UploadTranscriptPanel.tsx';
import { formatShortDate, getInitials } from '../../utils/date.ts';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function getFirstName(displayName?: string): string {
  if (!displayName || !displayName.trim()) return 'there';
  return displayName.trim().split(/\s+/)[0];
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading overview">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-2">
          <div className="h-6 w-52 bg-slate-200 rounded" />
          <div className="h-3.5 w-72 bg-slate-100 rounded" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-28 bg-slate-200 rounded-md" />
          <div className="h-8 w-32 bg-slate-200 rounded-md" />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-slate-100" />
              <div className="space-y-2 flex-1">
                <div className="h-6 w-12 bg-slate-200 rounded" />
                <div className="h-3 w-20 bg-slate-100 rounded" />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="h-4 w-36 bg-slate-200 rounded" />
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-11 bg-slate-100 rounded" />
          ))}
        </div>
        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="h-4 w-32 bg-slate-200 rounded" />
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-12 bg-slate-100 rounded" />
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm space-y-3">
        <div className="h-4 w-32 bg-slate-200 rounded" />
        <div className="h-2.5 w-full bg-slate-100 rounded-full" />
      </div>
    </div>
  );
}

export default function OverviewPage() {
  const { user, team, role } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState<OverviewResponse | null>(null);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [taskScope, setTaskScope] = useState<'team' | 'mine'>('team');

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [completingTaskId, setCompletingTaskId] = useState<string | null>(null);
  const [retryingMeetingId, setRetryingMeetingId] = useState<string | null>(null);

  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [taskModalMode, setTaskModalMode] = useState<'create' | 'edit'>('create');
  const [editingTask, setEditingTask] = useState<OverviewTask | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);

  const loadOverview = useCallback(async (silent = false) => {
    if (silent && inFlightRef.current) return;
    if (!silent) {
      abortControllerRef.current?.abort();
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    inFlightRef.current = true;

    if (!silent) {
      setIsLoading(true);
      setErrorMessage(null);
    }

    try {
      const res = await overviewApi.getOverview(controller.signal);
      setData(res);
      setErrorMessage(null);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      if (!silent) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to load workspace overview.',
        );
      }
    } finally {
      if (!controller.signal.aborted && abortControllerRef.current === controller) {
        inFlightRef.current = false;
        if (!silent) {
          setIsLoading(false);
        }
      }
    }
  }, []);

  useEffect(() => {
    void loadOverview(false);
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [loadOverview]);

  useEffect(() => {
    let active = true;
    if (!team?.id) return;
    tasksApi
      .getTeamMembers()
      .then((members) => {
        if (active) setTeamMembers(members);
      })
      .catch(() => {
        // TaskFormModal still falls back cleanly when members fail to preload
      });
    return () => {
      active = false;
    };
  }, [team?.id]);

  // Poll silently when any recent meeting is still queued or processing
  const hasActiveMeetings =
    data?.recentMeetings.some((m) => m.status === 'queued' || m.status === 'processing') ?? false;

  useEffect(() => {
    if (!hasActiveMeetings) return;
    const timer = setInterval(() => {
      void loadOverview(true);
    }, 4000);
    return () => clearInterval(timer);
  }, [hasActiveMeetings, loadOverview]);

  const canEditTask = (task: OverviewTask): boolean => {
    return role === 'owner' || task.assigneeUserId === user?.id;
  };

  const handleCompleteTask = async (task: OverviewTask) => {
    if (!canEditTask(task) || completingTaskId) return;
    setCompletingTaskId(task.id);
    setActionError(null);
    try {
      await tasksApi.updateTask(task.id, { status: 'completed' });
      await loadOverview(true);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to update task status.');
    } finally {
      setCompletingTaskId(null);
    }
  };

  const handleRetryMeeting = async (meetingId: string) => {
    if (retryingMeetingId) return;
    setRetryingMeetingId(meetingId);
    setActionError(null);
    try {
      await meetingsApi.retryMeeting(meetingId);
      await loadOverview(true);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to retry meeting.');
    } finally {
      setRetryingMeetingId(null);
    }
  };

  const handleUploadSuccess = (result: MeetingUploadResponse) => {
    setIsUploadOpen(false);
    navigate(`/meetings/${result.meeting.id}`);
  };

  const handleOpenCreateTask = () => {
    setEditingTask(null);
    setTaskModalMode('create');
    setIsTaskModalOpen(true);
  };

  const handleOpenEditTask = (task: OverviewTask) => {
    if (!canEditTask(task)) {
      navigate('/tasks');
      return;
    }
    setEditingTask(task);
    setTaskModalMode('edit');
    setIsTaskModalOpen(true);
  };

  if (isLoading && !data) {
    return <OverviewSkeleton />;
  }

  if (errorMessage && !data) {
    return (
      <div className="rounded-lg border border-rose-200 bg-white p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Unable to load overview</h2>
            <p className="text-xs text-slate-600 mt-0.5">{errorMessage}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview(false)}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-sm shrink-0 self-start sm:self-auto"
        >
          <RotateCw className="w-3.5 h-3.5" />
          <span>Try again</span>
        </button>
      </div>
    );
  }

  const counts = data?.counts ?? {
    meetings: { total: 0, completed: 0, processing: 0, failed: 0 },
    tasks: { total: 0, todo: 0, inProgress: 0, completed: 0, open: 0, overdue: 0, myOpen: 0 },
  };
  const visibleTasks =
    taskScope === 'mine' ? (data?.myUpcomingTasks ?? []) : (data?.upcomingTasks ?? []);
  const recentMeetings = data?.recentMeetings ?? [];

  const totalTasks = counts.tasks.total;
  const completedPct =
    totalTasks > 0 ? Math.round((counts.tasks.completed / totalTasks) * 100) : 0;
  const completedBarPct = totalTasks > 0 ? (counts.tasks.completed / totalTasks) * 100 : 0;
  const inProgressBarPct = totalTasks > 0 ? (counts.tasks.inProgress / totalTasks) * 100 : 0;

  return (
    <div className="space-y-5">
      {/* Header: Greeting + Primary Team Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            {getGreeting()}, {getFirstName(user?.displayName)}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Here&apos;s what&apos;s happening across {team?.name || 'your team'}.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleOpenCreateTask}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1"
          >
            <Plus className="w-3.5 h-3.5 text-slate-500" />
            <span>Create task</span>
          </button>

          <button
            type="button"
            onClick={() => setIsUploadOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-indigo-700 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload meeting</span>
          </button>
        </div>
      </div>

      {/* Inline Upload Transcript Panel */}
      {isUploadOpen && (
        <UploadTranscriptPanel
          onClose={() => setIsUploadOpen(false)}
          onSuccess={handleUploadSuccess}
        />
      )}

      {/* Action Error Banner */}
      {actionError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-rose-700"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="font-medium underline hover:text-rose-900"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4 Summary Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Link
          to="/meetings"
          className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm hover:border-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-semibold leading-none text-slate-900 tabular-nums">
                {counts.meetings.total}
              </p>
              <p className="text-xs font-medium text-slate-600 mt-1">Meetings</p>
              {counts.meetings.failed > 0 ? (
                <p className="text-[11px] font-medium text-rose-600 mt-0.5 truncate">
                  {counts.meetings.failed} failed — needs retry
                </p>
              ) : counts.meetings.processing > 0 ? (
                <p className="text-[11px] font-medium text-amber-700 mt-0.5 truncate">
                  {counts.meetings.processing} processing
                </p>
              ) : (
                <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                  {counts.meetings.completed} ready
                </p>
              )}
            </div>
          </div>
        </Link>

        <Link
          to="/tasks"
          className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm hover:border-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <ListTodo className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-semibold leading-none text-slate-900 tabular-nums">
                {counts.tasks.open}
              </p>
              <p className="text-xs font-medium text-slate-600 mt-1">Open tasks</p>
              <p className="text-[11px] text-slate-400 mt-0.5 truncate tabular-nums">
                {counts.tasks.myOpen} assigned to you
              </p>
            </div>
          </div>
        </Link>

        <Link
          to="/tasks"
          className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm hover:border-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-2xl font-semibold leading-none text-slate-900 tabular-nums">
                {counts.tasks.completed}
              </p>
              <p className="text-xs font-medium text-slate-600 mt-1">Completed tasks</p>
              <p className="text-[11px] text-slate-400 mt-0.5 truncate tabular-nums">
                {completedPct}% of all tasks
              </p>
            </div>
          </div>
        </Link>

        <Link
          to="/tasks"
          className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm hover:border-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                counts.tasks.overdue > 0
                  ? 'bg-rose-50 text-rose-600'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              <Clock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p
                className={`text-2xl font-semibold leading-none tabular-nums ${
                  counts.tasks.overdue > 0 ? 'text-rose-600' : 'text-slate-900'
                }`}
              >
                {counts.tasks.overdue}
              </p>
              <p className="text-xs font-medium text-slate-600 mt-1">Overdue tasks</p>
              <p
                className={`text-[11px] mt-0.5 truncate ${
                  counts.tasks.overdue > 0 ? 'text-rose-600 font-medium' : 'text-slate-400'
                }`}
              >
                {counts.tasks.overdue > 0 ? 'Needs attention' : 'All on schedule'}
              </p>
            </div>
          </div>
        </Link>
      </div>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Upcoming Deadlines */}
        <section className="lg:col-span-7 rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-3">
              <h2 className="text-sm font-semibold text-slate-900">Upcoming deadlines</h2>
              <div
                className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px]"
                role="group"
                aria-label="Filter upcoming tasks"
              >
                <button
                  type="button"
                  onClick={() => setTaskScope('team')}
                  className={`px-2 py-0.5 rounded font-medium transition-colors ${
                    taskScope === 'team'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Team
                </button>
                <button
                  type="button"
                  onClick={() => setTaskScope('mine')}
                  className={`px-2 py-0.5 rounded font-medium transition-colors tabular-nums ${
                    taskScope === 'mine'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Mine ({counts.tasks.myOpen})
                </button>
              </div>
            </div>

            <Link
              to="/tasks"
              className="inline-flex items-center gap-0.5 text-xs font-medium text-indigo-600 hover:text-indigo-700 focus-visible:outline-none focus-visible:underline"
            >
              <span>View all tasks</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {visibleTasks.length === 0 ? (
            <div className="p-8 text-center flex-1 flex flex-col items-center justify-center">
              <p className="text-sm font-medium text-slate-800">
                {taskScope === 'mine'
                  ? 'Nothing assigned to you right now'
                  : 'All caught up — no open tasks'}
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                {taskScope === 'mine'
                  ? 'Switch to Team to see shared tasks or create a new one for yourself.'
                  : 'Create a task to start tracking deliverables and deadlines for your team.'}
              </p>
              <button
                type="button"
                onClick={handleOpenCreateTask}
                className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5 text-slate-500" />
                <span>Create task</span>
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {visibleTasks.map((task) => {
                const editable = canEditTask(task);
                const isUpdating = completingTaskId === task.id;
                const due = formatDueDate(task.dueDate, task.status);
                const statusBadge =
                  task.status === 'in_progress'
                    ? {
                        pill: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
                        dot: 'bg-indigo-600',
                        label: 'In progress',
                      }
                    : {
                        pill: 'bg-slate-100 text-slate-700 border-slate-200/80',
                        dot: 'bg-slate-500',
                        label: 'To do',
                      };

                return (
                  <li
                    key={task.id}
                    className="px-5 py-3 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        disabled={!editable || isUpdating}
                        onClick={() => void handleCompleteTask(task)}
                        aria-label={`Mark "${task.title}" as completed`}
                        title={
                          editable
                            ? 'Mark as completed'
                            : 'Only the assignee or team owner can complete this task'
                        }
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          editable
                            ? 'border-slate-300 bg-white hover:border-indigo-500 hover:bg-indigo-50 cursor-pointer'
                            : 'border-slate-200 bg-slate-50 opacity-50 cursor-not-allowed'
                        }`}
                      >
                        {isUpdating ? (
                          <Loader2 className="w-3 h-3 animate-spin text-indigo-600" />
                        ) : (
                          <Check className="w-3 h-3 text-transparent" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEditTask(task)}
                          className="text-left text-xs font-medium text-slate-900 hover:text-indigo-600 transition-colors truncate block w-full focus-visible:outline-none focus-visible:underline"
                        >
                          {task.title}
                        </button>
                        {task.sourceMeetingTitle && (
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            From: {task.sourceMeetingTitle}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 pl-7 sm:pl-0 shrink-0">
                      <PriorityIndicator priority={task.priority} />

                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusBadge.pill}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full ${statusBadge.dot}`}
                        />
                        <span>{statusBadge.label}</span>
                      </span>

                      <span className={`text-xs w-16 text-right tabular-nums ${due.className}`}>
                        {due.text}
                      </span>

                      {task.assignee && (
                        <div
                          title={task.assignee.displayName}
                          className={`w-6 h-6 rounded-full border flex items-center justify-center text-[10px] font-semibold shrink-0 ${getAvatarColor(
                            task.assignee.id,
                          )}`}
                        >
                          {getInitials(task.assignee.displayName, task.assignee.email)}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Right: Recent Meetings */}
        <section className="lg:col-span-5 rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Recent meetings</h2>
            <Link
              to="/meetings"
              className="inline-flex items-center gap-0.5 text-xs font-medium text-indigo-600 hover:text-indigo-700 focus-visible:outline-none focus-visible:underline"
            >
              <span>View all</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {recentMeetings.length === 0 ? (
            <div className="p-8 text-center flex-1 flex flex-col items-center justify-center">
              <p className="text-sm font-medium text-slate-800">No meetings uploaded yet</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Upload a `.txt` meeting transcript to extract its text and track processing status.
              </p>
              <button
                type="button"
                onClick={() => setIsUploadOpen(true)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 shadow-sm"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload meeting</span>
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentMeetings.map((meeting) => {
                const isRetrying = retryingMeetingId === meeting.id;
                return (
                  <li key={meeting.id} className="hover:bg-slate-50/70 transition-colors">
                    <div className="px-5 py-3 flex items-center justify-between gap-3">
                      <Link
                        to={`/meetings/${meeting.id}`}
                        className="flex items-center gap-3 min-w-0 flex-1 focus-visible:outline-none focus-visible:underline"
                      >
                        <div className="w-8 h-8 rounded-md bg-slate-100 border border-slate-200/70 text-slate-600 flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-slate-900 truncate">
                            {meeting.title}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            {formatShortDate(meeting.createdAt)}
                            {meeting.uploadedBy?.displayName
                              ? ` · ${meeting.uploadedBy.displayName}`
                              : ''}
                          </p>
                        </div>
                      </Link>

                      <div className="flex items-center gap-2 shrink-0">
                        {meeting.status === 'failed' && (
                          <button
                            type="button"
                            disabled={isRetrying}
                            onClick={() => void handleRetryMeeting(meeting.id)}
                            className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                          >
                            {isRetrying ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <RotateCw className="w-3 h-3" />
                            )}
                            <span>Retry</span>
                          </button>
                        )}
                        <MeetingStatusBadge status={meeting.status} stage={meeting.stage} />
                        <Link
                          to={`/meetings/${meeting.id}`}
                          aria-label={`Open ${meeting.title}`}
                          className="text-slate-400 hover:text-slate-600 p-0.5"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </Link>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Bottom: Task Completion Progress */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-slate-900">Task completion</h2>
          <p className="text-xs text-slate-500 tabular-nums">
            <span className="font-semibold text-slate-900">{completedPct}%</span> of{' '}
            {totalTasks} {totalTasks === 1 ? 'task' : 'tasks'} completed
          </p>
        </div>

        <div
          className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden flex"
          role="progressbar"
          aria-valuenow={completedPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Team task completion"
        >
          {completedBarPct > 0 && (
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${completedBarPct}%` }}
            />
          )}
          {inProgressBarPct > 0 && (
            <div
              className="h-full bg-indigo-600 transition-all duration-300"
              style={{ width: `${inProgressBarPct}%` }}
            />
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-5 text-xs text-slate-600 tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="w-2 h-2 rounded-full bg-emerald-600" />
            <span>Completed {counts.tasks.completed}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="w-2 h-2 rounded-full bg-indigo-600" />
            <span>In progress {counts.tasks.inProgress}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="w-2 h-2 rounded-full bg-slate-300" />
            <span>To do {counts.tasks.todo}</span>
          </span>
        </div>
      </section>

      {/* Shared Task Create / Edit Modal */}
      <TaskFormModal
        isOpen={isTaskModalOpen}
        mode={taskModalMode}
        task={editingTask}
        teamMembers={teamMembers}
        currentUser={user}
        currentRole={role}
        onClose={() => setIsTaskModalOpen(false)}
        onSuccess={() => {
          setIsTaskModalOpen(false);
          void loadOverview(true);
        }}
      />
    </div>
  );
}
