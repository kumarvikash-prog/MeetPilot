import { apiClient } from './client.ts';
import type { OverviewResponse } from '../types/overview.ts';

function getLocalDateYYYYMMDD(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const overviewApi = {
  async getOverview(signal?: AbortSignal): Promise<OverviewResponse> {
    const today = getLocalDateYYYYMMDD();
    return apiClient.get<OverviewResponse>(`/api/v1/overview?today=${today}`, { signal });
  },
};
