import { apiClient } from './client.ts';
import type {
  AskHistoryEntry,
  AskHistoryListResponse,
  AskRequest,
  AskResponse,
  DeleteAskHistoryResponse,
} from '../types/ask.ts';

export const askApi = {
  async askQuestion(payload: AskRequest, signal?: AbortSignal): Promise<AskResponse> {
    return apiClient.post<AskResponse>('/api/v1/ask', payload, { signal });
  },

  async listHistory(
    params: { limit?: number; offset?: number } = {},
    signal?: AbortSignal,
  ): Promise<AskHistoryListResponse> {
    const query = new URLSearchParams();
    if (params.limit !== undefined) query.set('limit', String(params.limit));
    if (params.offset !== undefined) query.set('offset', String(params.offset));
    const qs = query.toString();
    return apiClient.get<AskHistoryListResponse>(`/api/v1/ask/history${qs ? `?${qs}` : ''}`, {
      signal,
    });
  },

  async getHistoryEntry(id: string, signal?: AbortSignal): Promise<{ entry: AskHistoryEntry }> {
    return apiClient.get<{ entry: AskHistoryEntry }>(`/api/v1/ask/history/${id}`, { signal });
  },

  async deleteHistoryEntry(id: string): Promise<DeleteAskHistoryResponse> {
    return apiClient.delete<DeleteAskHistoryResponse>(`/api/v1/ask/history/${id}`);
  },
};
