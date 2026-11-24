import { apiClient } from './client.ts';
import type { TaskListQuery, TaskListResponse, Task, CreateTaskInput, UpdateTaskInput } from '../types/task.ts';
import type { TeamMember } from '../types/workspace.ts';

export const tasksApi = {
  async getTasks(params: TaskListQuery = {}, signal?: AbortSignal): Promise<TaskListResponse> {
    const searchParams = new URLSearchParams();
    if (params.status) {
      searchParams.set('status', params.status);
    }
    if (params.priority) {
      searchParams.set('priority', params.priority);
    }
    if (params.assignee) {
      searchParams.set('assignee', params.assignee);
    }
    if (typeof params.limit === 'number') {
      searchParams.set('limit', params.limit.toString());
    }
    if (typeof params.offset === 'number') {
      searchParams.set('offset', params.offset.toString());
    }

    const queryStr = searchParams.toString();
    const endpoint = queryStr ? `/api/v1/tasks?${queryStr}` : '/api/v1/tasks';
    return apiClient.get<TaskListResponse>(endpoint, { signal });
  },

  async getTask(id: string, signal?: AbortSignal): Promise<{ task: Task }> {
    return apiClient.get<{ task: Task }>(`/api/v1/tasks/${id}`, { signal });
  },

  async createTask(input: CreateTaskInput, signal?: AbortSignal): Promise<{ task: Task }> {
    return apiClient.post<{ task: Task }>('/api/v1/tasks', input, { signal });
  },

  async updateTask(id: string, input: UpdateTaskInput, signal?: AbortSignal): Promise<{ task: Task }> {
    return apiClient.patch<{ task: Task }>(`/api/v1/tasks/${id}`, input, { signal });
  },

  async deleteTask(id: string, signal?: AbortSignal): Promise<{ status: string; id: string }> {
    return apiClient.delete<{ status: string; id: string }>(`/api/v1/tasks/${id}`, undefined, { signal });
  },

  async getTeamMembers(signal?: AbortSignal): Promise<TeamMember[]> {
    const response = await apiClient.get<{ members: TeamMember[] }>('/api/v1/team/members', { signal });
    return response.members;
  },
};

