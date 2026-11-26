import { apiClient } from './client.ts';
import type {
  MeetingDetailResponse,
  MeetingListResponse,
  MeetingRetryResponse,
  MeetingTranscriptResponse,
  MeetingUploadResponse,
} from '../types/meeting.ts';

export const MAX_UPLOAD_BYTES = 5_242_880; // 5 MB (matches backend D8 default)

export function validateTranscriptFile(file: { name: string; size: number }): string | null {
  if (!file.name.toLowerCase().endsWith('.txt')) {
    return 'Only .txt transcript files are supported.';
  }
  if (file.size === 0) {
    return 'This file is empty. Select a .txt file with transcript text.';
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return 'File exceeds the 5 MB upload limit. Please select a smaller .txt file.';
  }
  return null;
}

export const meetingsApi = {
  async listMeetings(
    params: { limit?: number; offset?: number } = {},
    signal?: AbortSignal,
  ): Promise<MeetingListResponse> {
    const query = new URLSearchParams();
    if (params.limit !== undefined) query.set('limit', String(params.limit));
    if (params.offset !== undefined) query.set('offset', String(params.offset));
    const qs = query.toString();
    return apiClient.get<MeetingListResponse>(`/api/v1/meetings${qs ? `?${qs}` : ''}`, { signal });
  },

  async getMeeting(id: string, signal?: AbortSignal): Promise<MeetingDetailResponse> {
    return apiClient.get<MeetingDetailResponse>(`/api/v1/meetings/${id}`, { signal });
  },

  async uploadMeeting(
    file: File,
    title?: string,
    options?: { onProgress?: (percent: number) => void; signal?: AbortSignal },
  ): Promise<MeetingUploadResponse> {
    const formData = new FormData();
    formData.append('file', file);
    if (title && title.trim().length > 0) {
      formData.append('title', title.trim());
    }
    return apiClient.uploadWithProgress<MeetingUploadResponse>('/api/v1/meetings', formData, options);
  },

  async renameMeeting(id: string, title: string): Promise<MeetingDetailResponse> {
    return apiClient.patch<MeetingDetailResponse>(`/api/v1/meetings/${id}`, { title });
  },

  async getTranscript(id: string, signal?: AbortSignal): Promise<MeetingTranscriptResponse> {
    return apiClient.get<MeetingTranscriptResponse>(`/api/v1/meetings/${id}/transcript`, { signal });
  },

  async retryMeeting(id: string): Promise<MeetingRetryResponse> {
    return apiClient.post<MeetingRetryResponse>(`/api/v1/meetings/${id}/retry`);
  },
};
