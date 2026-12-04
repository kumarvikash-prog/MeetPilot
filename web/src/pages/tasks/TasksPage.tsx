import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.tsx';
import { tasksApi } from '../../api/tasks.ts';
import type { Task, TaskPriority, TaskStatus } from '../../types/task.ts';
import type { TeamMember } from '../../types/workspace.ts';

import { TaskPageHeader } from '../../components/tasks/TaskPageHeader.tsx';
import { TaskFiltersBar } from '../../components/tasks/TaskFiltersBar.tsx';
import { TaskList } from '../../components/tasks/TaskList.tsx';
import { TaskListSkeleton } from '../../components/tasks/TaskListSkeleton.tsx';
import { TaskEmptyState } from '../../components/tasks/TaskEmptyState.tsx';
import { TaskErrorState } from '../../components/tasks/TaskErrorState.tsx';
import { TaskPagination } from '../../components/tasks/TaskPagination.tsx';
import { TaskFormModal } from '../../components/tasks/TaskFormModal.tsx';
import { DeleteTaskConfirmDialog } from '../../components/tasks/DeleteTaskConfirmDialog.tsx';

const PAGE_LIMIT = 20;

export default function TasksPage() {
  const { user, role, team } = useAuth();
  const [searchParams] = useSearchParams();
  const highlightedTaskId = searchParams.get('taskId');

  const [status, setStatus] = useState<TaskStatus | 'all'>('all');
  const [priority, setPriority] = useState<TaskPriority | 'all'>('all');
  const [assignee, setAssignee] = useState<string>('all');
  const [offset, setOffset] = useState<number>(0);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Modal dialog states
  const [isFormModalOpen, setIsFormModalOpen] = useState<boolean>(false);
  const [formModalMode, setFormModalMode] = useState<'create' | 'edit'>('create');
  const [activeTask, setActiveTask] = useState<Task | null>(null);

  const [deletingTask, setDeletingTask] = useState<Task | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  // Load team members for the assignee dropdown filter and modal selector
  useEffect(() => {
    let isMounted = true;
    const fetchMembers = async () => {
      try {
        const members = await tasksApi.getTeamMembers();
        if (isMounted) {
          setTeamMembers(members);
        }
      } catch {
        // Fallback: assignee dropdown will still support 'all' and 'me'
      }
    };

    if (team?.id) {
      fetchMembers();
    }

    return () => {
      isMounted = false;
    };
  }, [team?.id]);

  // Main task list query handler
  const loadTasks = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const response = await tasksApi.getTasks(
        {
          status: status === 'all' ? undefined : status,
          priority: priority === 'all' ? undefined : priority,
          assignee: assignee === 'all' ? undefined : assignee,
          limit: PAGE_LIMIT,
          offset,
        },
        controller.signal,
      );

      setTasks(response.tasks);
      setTotal(response.total);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      const message = err instanceof Error ? err.message : 'An unexpected error occurred while loading tasks.';
      setErrorMessage(message);
    } finally {
      if (!controller.signal.aborted && abortControllerRef.current === controller) {
        setIsLoading(false);
      }
    }
  }, [status, priority, assignee, offset]);

  useEffect(() => {
    loadTasks();
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [loadTasks]);

  const handleStatusChange = (newStatus: TaskStatus | 'all') => {
    setStatus(newStatus);
    setOffset(0);
  };

  const handlePriorityChange = (newPriority: TaskPriority | 'all') => {
    setPriority(newPriority);
    setOffset(0);
  };

  const handleAssigneeChange = (newAssignee: string) => {
    setAssignee(newAssignee);
    setOffset(0);
  };

  const handleResetFilters = () => {
    setStatus('all');
    setPriority('all');
    setAssignee('all');
    setOffset(0);
  };

  // Open Create Modal
  const handleOpenCreateModal = () => {
    setFormModalMode('create');
    setActiveTask(null);
    setIsFormModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (task: Task) => {
    setFormModalMode('edit');
    setActiveTask(task);
    setIsFormModalOpen(true);
  };

  // Check if a task matches the active filter criteria
  const taskMatchesFilters = (task: Task) => {
    if (status !== 'all' && task.status !== status) return false;
    if (priority !== 'all' && task.priority !== priority) return false;
    if (assignee !== 'all') {
      if (assignee === 'me') {
        if (task.assigneeUserId !== user?.id) return false;
      } else {
        if (task.assigneeUserId !== assignee) return false;
      }
    }
    return true;
  };

  // Form submit success handler
  const handleFormSuccess = (savedTask: Task) => {
    if (formModalMode === 'create') {
      if (taskMatchesFilters(savedTask)) {
        if (offset === 0) {
          setTasks((prev) => [savedTask, ...prev.slice(0, PAGE_LIMIT - 1)]);
        }
        setTotal((prev) => prev + 1);
      }
      if (offset > 0) {
        loadTasks();
      }
    } else {
      if (taskMatchesFilters(savedTask)) {
        setTasks((prev) => prev.map((t) => (t.id === savedTask.id ? savedTask : t)));
      } else {
        // Task no longer satisfies active filters: remove from current view
        setTasks((prev) => prev.filter((t) => t.id !== savedTask.id));
        setTotal((prev) => Math.max(0, prev - 1));
        if (tasks.length === 1 && offset > 0) {
          setOffset((prev) => Math.max(0, prev - PAGE_LIMIT));
        }
      }
    }
  };

  // Open Delete Dialog
  const handleOpenDeleteDialog = (task: Task) => {
    setDeletingTask(task);
  };

  // Quick inline status change (dropdown pill or checkbox click)
  const handleTaskStatusChange = async (task: Task, newStatus: TaskStatus) => {
    if (task.status === newStatus) return;

    const previousTasks = [...tasks];
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, status: newStatus } : t)),
    );

    try {
      const res = await tasksApi.updateTask(task.id, { status: newStatus });
      if (status !== 'all' && newStatus !== status) {
        setTasks((prev) => prev.filter((t) => t.id !== task.id));
        setTotal((prev) => Math.max(0, prev - 1));
        if (tasks.length === 1 && offset > 0) {
          setOffset((prev) => Math.max(0, prev - PAGE_LIMIT));
        }
      } else {
        setTasks((prev) =>
          prev.map((t) => (t.id === task.id ? res.task : t)),
        );
      }
    } catch (err: unknown) {
      setTasks(previousTasks);
      const msg = err instanceof Error ? err.message : 'Failed to update task status';
      setErrorMessage(msg);
    }
  };

  // Confirm Delete
  const handleConfirmDelete = async (taskId: string) => {
    await tasksApi.deleteTask(taskId);
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    setTotal((prev) => Math.max(0, prev - 1));
    if (tasks.length === 1 && offset > 0) {
      setOffset((prev) => Math.max(0, prev - PAGE_LIMIT));
    }
  };

  const hasActiveFilters = status !== 'all' || priority !== 'all' || assignee !== 'all';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <TaskPageHeader role={role} onCreateTask={handleOpenCreateModal} />

      {/* Filter and Control Section */}
      <TaskFiltersBar
        status={status}
        priority={priority}
        assignee={assignee}
        teamMembers={teamMembers}
        loadedCount={tasks.length}
        totalCount={total}
        onStatusChange={handleStatusChange}
        onPriorityChange={handlePriorityChange}
        onAssigneeChange={handleAssigneeChange}
        onResetFilters={handleResetFilters}
      />

      {/* Main Task List Area */}
      {isLoading ? (
        <TaskListSkeleton />
      ) : errorMessage ? (
        <TaskErrorState message={errorMessage} onRetry={loadTasks} />
      ) : tasks.length === 0 ? (
        <TaskEmptyState
          isFiltered={hasActiveFilters}
          onResetFilters={handleResetFilters}
          onCreateTask={handleOpenCreateModal}
        />
      ) : (
        <div className="space-y-4">
          <TaskList
            tasks={tasks}
            total={total}
            teamMembers={teamMembers}
            currentUserId={user?.id}
            currentRole={role}
            highlightedTaskId={highlightedTaskId}
            onEdit={handleOpenEditModal}
            onDelete={handleOpenDeleteDialog}
            onStatusChange={handleTaskStatusChange}
          />
          <TaskPagination
            total={total}
            limit={PAGE_LIMIT}
            offset={offset}
            onPageChange={setOffset}
          />
        </div>
      )}

      {/* Create / Edit Task Modal */}
      <TaskFormModal
        isOpen={isFormModalOpen}
        mode={formModalMode}
        task={activeTask}
        teamMembers={teamMembers}
        currentUser={user}
        currentRole={role}
        onClose={() => {
          setIsFormModalOpen(false);
          setActiveTask(null);
        }}
        onSuccess={handleFormSuccess}
      />

      {/* Delete Confirmation Dialog */}
      <DeleteTaskConfirmDialog
        isOpen={!!deletingTask}
        task={deletingTask}
        onClose={() => setDeletingTask(null)}
        onConfirmDelete={handleConfirmDelete}
      />
    </div>
  );
}
