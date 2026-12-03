import type { JobStage, ProcessingStatus } from '../../types/meeting.ts';

export type MeetingTabKey = 'summary' | 'action_items' | 'decisions' | 'transcript';

export function getDefaultMeetingTab(hasAnalysis: boolean): MeetingTabKey {
  return hasAnalysis ? 'summary' : 'transcript';
}

export function formatSuggestedOwner(text: string | null): {
  label: string;
  isSpecified: boolean;
} {
  const trimmed = (text ?? '').trim();
  if (!trimmed) {
    return { label: 'Not specified', isSpecified: false };
  }
  return { label: trimmed, isSpecified: true };
}

export function formatActionDueDate(dueDate: string | null): string | null {
  if (!dueDate) return null;
  const trimmed = dueDate.trim();
  if (!trimmed) return null;

  const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoDateMatch) {
    const year = Number(isoDateMatch[1]);
    const monthIndex = Number(isoDateMatch[2]) - 1;
    const day = Number(isoDateMatch[3]);
    const utcDate = new Date(Date.UTC(year, monthIndex, day));
    if (
      utcDate.getUTCFullYear() === year &&
      utcDate.getUTCMonth() === monthIndex &&
      utcDate.getUTCDate() === day
    ) {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(utcDate);
    }
    return trimmed;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(parsed);
}

export function getEvidenceBadgeInfo(evidenceVerified: boolean): {
  label: 'Verified quote' | 'Unverified';
  tone: 'emerald' | 'rose';
  title: string;
} {
  if (evidenceVerified) {
    return {
      label: 'Verified quote',
      tone: 'emerald',
      title: 'Quote verified verbatim against the transcript',
    };
  }
  return {
    label: 'Unverified',
    tone: 'rose',
    title: 'Could not confirm this quote verbatim in the transcript',
  };
}

export function getAnalysisUnavailableCopy(
  status: ProcessingStatus,
  stage: JobStage,
): {
  title: string;
  description: string;
} {
  if (status === 'failed') {
    return {
      title: 'Analysis did not finish',
      description:
        'Processing stopped before AI analysis could be saved. Review the error banner above or view the raw transcript.',
    };
  }

  if (status === 'queued' || status === 'processing') {
    const stageCopy =
      stage === 'extracting'
        ? 'Extracting transcript text before running analysis.'
        : stage === 'analyzing'
          ? 'Generating the summary, decisions, and proposed action items.'
          : 'Waiting in queue to analyze this transcript.';
    return {
      title: 'Analysis in progress',
      description: `${stageCopy} Results will appear automatically when ready.`,
    };
  }

  return {
    title: 'No AI analysis available yet',
    description:
      'Summary, decisions, and proposed action items appear here once analysis completes.',
  };
}
