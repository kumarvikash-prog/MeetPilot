import { apiClient } from './client.ts';
import type {
  ActionItemResponse,
  ConvertActionItemPayload,
  UpdateActionItemPayload,
} from '../types/meeting.ts';
import type { Task } from '../types/task.ts';

export const actionItemsApi = {
  async updateActionItem(
    id: string,
    payload: UpdateActionItemPayload,
  ): Promise<ActionItemResponse> {
    return apiClient.patch<ActionItemResponse>(`/api/v1/action-items/${id}`, payload);
  },

  async approveActionItem(id: string): Promise<ActionItemResponse> {
    return apiClient.post<ActionItemResponse>(`/api/v1/action-items/${id}/approve`);
  },

  async rejectActionItem(id: string): Promise<ActionItemResponse> {
    return apiClient.post<ActionItemResponse>(`/api/v1/action-items/${id}/reject`);
  },

  async reopenActionItem(id: string): Promise<ActionItemResponse> {
    return apiClient.post<ActionItemResponse>(`/api/v1/action-items/${id}/reopen`);
  },

  async convertActionItem(
    id: string,
    payload: ConvertActionItemPayload = {},
  ): Promise<{ task: Task }> {
    return apiClient.post<{ task: Task }>(`/api/v1/action-items/${id}/convert`, payload);
  },
};
