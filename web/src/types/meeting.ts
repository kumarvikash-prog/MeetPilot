export type ProcessingStatus = 'queued' | 'processing' | 'completed' | 'failed';
export type JobStage = 'extracting' | 'analyzing' | 'indexing' | null;

export interface MeetingUserSummary {
  id: string;
  displayName: string;
  email: string;
}

export interface MeetingKeyPoint {
  text: string;
}

export interface MeetingAnalysis {
  id: string;
  summary: string;
  keyPoints: MeetingKeyPoint[];
  createdAt: string;
}

export interface MeetingDecision {
  id: string;
  title: string;
  description: string | null;
  sourceExcerpt: string;
  evidenceVerified: boolean;
  createdAt: string;
}

export interface MeetingActionItem {
  id: string;
  title: string;
  description: string | null;
  suggestedOwnerText: string | null;
  assignedUserId: string | null;
  dueDate: string | null;
  priority: 'low' | 'medium' | 'high';
  status: 'pending' | 'approved' | 'rejected';
  sourceExcerpt: string;
  evidenceVerified: boolean;
  convertedTaskId?: string | null;
  convertedTaskStatus?: 'todo' | 'in_progress' | 'completed' | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateActionItemPayload {
  title?: string;
  description?: string | null;
  dueDate?: string | null;
  priority?: 'low' | 'medium' | 'high';
  assignedUserId?: string | null;
}

export interface ConvertActionItemPayload {
  assigneeUserId?: string;
}

export interface ActionItemResponse {
  actionItem: MeetingActionItem;
}

export interface Meeting {
  id: string;
  workspaceId: string;
  title: string;
  uploadedByUserId: string;
  processingStatus: ProcessingStatus;
  status: ProcessingStatus;
  stage: JobStage;
  error: string | null;
  hasAnalysis: boolean;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  uploadedBy?: MeetingUserSummary;
  analysis?: MeetingAnalysis | null;
  decisions?: MeetingDecision[];
  actionItems?: MeetingActionItem[];
}

export interface MeetingJob {
  id: string;
  meetingId: string;
  workspaceId: string;
  status: ProcessingStatus;
  stage: JobStage;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MeetingTranscript {
  id: string;
  meetingId: string;
  content: string;
  createdAt: string;
}

export interface MeetingListResponse {
  meetings: Meeting[];
  total: number;
  limit: number;
  offset: number;
}

export interface MeetingDetailResponse {
  meeting: Meeting;
}

export interface MeetingUploadResponse {
  meeting: Omit<Meeting, 'status' | 'stage' | 'error' | 'hasAnalysis'>;
  job: MeetingJob;
}

export interface MeetingTranscriptResponse {
  transcript: MeetingTranscript;
}

export interface MeetingRetryResponse {
  meeting: Omit<Meeting, 'status' | 'stage' | 'error' | 'hasAnalysis'>;
  job: MeetingJob;
}
