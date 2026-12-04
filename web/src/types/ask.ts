export interface AskCitation {
  chunkId: string;
  meetingId: string;
  meetingTitle: string;
  meetingDate: string;
  excerpt: string;
  link: string;
}

export interface AskRequest {
  question: string;
  meetingId?: string;
}

export interface AskResponse {
  historyId: string;
  createdAt: string;
  answerable: boolean;
  answer: string;
  citations: AskCitation[];
}

export interface AskHistorySummary {
  id: string;
  question: string;
  answerable: boolean;
  createdAt: string;
}

export interface AskHistoryEntry extends AskHistorySummary {
  answer: string;
  citations: AskCitation[];
}

export interface AskHistoryListResponse {
  entries: AskHistorySummary[];
  total: number;
  limit: number;
  offset: number;
}

export interface DeleteAskHistoryResponse {
  status: 'ok';
  id: string;
}
