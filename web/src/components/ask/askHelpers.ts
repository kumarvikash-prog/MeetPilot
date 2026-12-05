import type { AskHistorySummary } from '../../types/ask.ts';
import type { Meeting } from '../../types/meeting.ts';

export interface HistoryPaginationInfo {
  currentPage: number;
  totalPages: number;
  startItem: number;
  endItem: number;
  canGoPrevious: boolean;
  canGoNext: boolean;
}

export function getHistoryPaginationInfo(
  total: number,
  limit: number,
  offset: number,
): HistoryPaginationInfo {
  const safeLimit = Math.max(1, limit);
  const safeTotal = Math.max(0, total);
  const currentPage = Math.floor(offset / safeLimit) + 1;
  const totalPages = Math.max(1, Math.ceil(safeTotal / safeLimit));
  const startItem = safeTotal === 0 ? 0 : offset + 1;
  const endItem = Math.min(offset + safeLimit, safeTotal);

  return {
    currentPage,
    totalPages,
    startItem,
    endItem,
    canGoPrevious: offset > 0,
    canGoNext: offset + safeLimit < safeTotal,
  };
}

export function getNextHistoryOffsetAfterDelete(
  currentOffset: number,
  entriesCountOnPage: number,
  limit: number,
): number {
  if (entriesCountOnPage <= 1 && currentOffset > 0) {
    return Math.max(0, currentOffset - limit);
  }
  return currentOffset;
}

export function getNextSelectedIdAfterDelete(
  entries: ReadonlyArray<AskHistorySummary>,
  deletedId: string,
  currentlySelectedId: string | null,
): string | null {
  if (currentlySelectedId !== deletedId) {
    return currentlySelectedId;
  }
  const idx = entries.findIndex((item) => item.id === deletedId);
  if (idx === -1) return null;
  const remaining = entries.filter((item) => item.id !== deletedId);
  if (remaining.length === 0) return null;
  const nextItem = remaining[Math.min(idx, remaining.length - 1)];
  return nextItem?.id ?? null;
}

export function getHistoryStatusLabel(answerable: boolean): string {
  return answerable ? 'Grounded answer' : 'No evidence found';
}

export function getCitationCountLabel(count: number): string {
  if (count === 1) return '1 cited passage';
  return `${count} cited passages`;
}

export const ASK_QUESTION_MAX_LENGTH = 500;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AskScope {
  meetingId: string | null;
  meetingTitle: string | null;
}

export function buildAskAboutMeetingUrl(meetingId: string, meetingTitle: string): string {
  const params = new URLSearchParams({
    meetingId,
    title: meetingTitle,
  });
  return `/ask?${params.toString()}`;
}

export function parseAskScopeFromSearchParams(searchParams: URLSearchParams): AskScope {
  const rawMeetingId = searchParams.get('meetingId')?.trim() || '';
  if (!UUID_PATTERN.test(rawMeetingId)) {
    return { meetingId: null, meetingTitle: null };
  }
  const rawTitle = searchParams.get('title')?.trim() || null;
  return {
    meetingId: rawMeetingId,
    meetingTitle: rawTitle,
  };
}

export interface QuestionLengthInfo {
  trimmedLength: number;
  maxLength: number;
  isNearLimit: boolean;
  isOverLimit: boolean;
  canSubmit: boolean;
}

export function getQuestionLengthInfo(question: string): QuestionLengthInfo {
  const trimmedLength = question.trim().length;
  return {
    trimmedLength,
    maxLength: ASK_QUESTION_MAX_LENGTH,
    isNearLimit: trimmedLength >= ASK_QUESTION_MAX_LENGTH - 50,
    isOverLimit: trimmedLength > ASK_QUESTION_MAX_LENGTH,
    canSubmit: trimmedLength >= 1 && trimmedLength <= ASK_QUESTION_MAX_LENGTH,
  };
}

export function getCompletedMeetingsForScope(
  meetings: ReadonlyArray<Meeting>,
): Meeting[] {
  return meetings.filter((m) => (m.status ?? m.processingStatus) === 'completed');
}

export function buildAskStarterPrompts(meetingTitle: string | null): string[] {
  if (meetingTitle) {
    return [
      `What final decisions were agreed in ${meetingTitle}?`,
      `Who owns the action items and deadlines from ${meetingTitle}?`,
      `Were any blockers or open risks raised in ${meetingTitle}?`,
    ];
  }

  return [
    'What key decisions were finalized in our recent meetings?',
    'Who owns the upcoming deadlines or action items?',
    'What blockers or open risks came up across our meetings?',
  ];
}

export function getThinkingStageLabel(elapsedSeconds: number): string {
  if (elapsedSeconds < 2) {
    return 'Searching indexed passages in completed meetings…';
  }
  return 'Synthesizing grounded answer and verifying citations…';
}

const LONG_EXCERPT_THRESHOLD = 160;

export function isLongCitationExcerpt(excerpt: string): boolean {
  const normalized = excerpt.trim();
  return normalized.length > LONG_EXCERPT_THRESHOLD || normalized.includes('\n');
}
