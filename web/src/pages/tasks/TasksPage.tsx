import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { tasksApi } from '../../api/tasks.ts';
import type { Task, TaskStatus } from '../../types/task.ts';
import type { TeamMember } from '../../types/workspace.ts';

import { TaskPageHeader } from '../../components/tasks/TaskPageHeader.tsx';
import { TaskFiltersBar } from '../../components/tasks/TaskFiltersBar.tsx';
import { TaskList } from '../../components/tasks/TaskList.tsx';
import { TaskListSkeleton } from '../../components/tasks/TaskListSkeleton.tsx';
import { TaskEmptyState } from '../../components/tasks/TaskEmptyState.tsx';
import { TaskErrorState } from '../../components/tasks/TaskErrorState.tsx';
import { TaskPagination } from '../../components/tasks/TaskPagination.tsx';

const PAGE_LIMIT = 20;

export default function TasksPage() {
  const { role, team } = useAuth();

  const [status, setStatus] = useState<TaskStatus | 'all'>('all');
  const [assignee, setAssignee] = useState<string>('all');
  const [offset, setOffset] = useState<number>(0);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  // Load team members for the assignee dropdown filter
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
      setIsLoading(false);
    }
  }, [status, assignee, offset]);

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

  const handleAssigneeChange = (newAssignee: string) => {
    setAssignee(newAssignee);
    setOffset(0);
  };

  const handleResetFilters = () => {
    setStatus('all');
    setAssignee('all');
    setOffset(0);
  };

  const handleCreateTask = () => {
    // Step 3.5 will open the Create Task modal
    alert(
      role === 'owner'
        ? 'Create task modal will be available in Step 3.5 (Owners can assign to any member).'
        : 'Create task modal will be available in Step 3.5 (Members can assign to themselves).',
    );
  };

  const hasActiveFilters = status !== 'all' || assignee !== 'all';

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <TaskPageHeader role={role} onCreateTask={handleCreateTask} />

      {/* Filter and Control Section */}
      <TaskFiltersBar
        status={status}
        assignee={assignee}
        teamMembers={teamMembers}
        loadedCount={tasks.length}
        totalCount={total}
        onStatusChange={handleStatusChange}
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
          onCreateTask={handleCreateTask}
        />
      ) : (
        <div className="space-y-4">
          <TaskList tasks={tasks} total={total} />
          <TaskPagination
            total={total}
            limit={PAGE_LIMIT}
            offset={offset}
            onPageChange={setOffset}
          />
        </div>
      )}
    </div>
  );
}
