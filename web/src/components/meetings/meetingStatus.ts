import type { JobStage, ProcessingStatus } from '../../types/meeting.ts';

export type StepState = 'done' | 'active' | 'queued' | 'failed' | 'pending';

export interface FailureBannerInfo {
  title: string;
  detail: string | null;
  actionKind: 'retry' | 'upload';
  buttonLabel: string;
}

export interface BadgePresentation {
  label: string;
  tone: 'emerald' | 'rose' | 'amber';
  pulse: boolean;
}

const PERMANENT_EXTRACTION_PATTERNS = [
  /nul bytes/i,
  /transcript_too_long/i,
  /too long/i,
  /no_extractable_text/i,
  /encrypted_pdf/i,
  /unreadable/i,
  /scanned/i,
  /empty_file/i,
  /invalid_file/i,
  /invalid utf-8/i,
];

export function isPermanentExtractionError(error: string | null): boolean {
  if (!error) return false;
  return PERMANENT_EXTRACTION_PATTERNS.some((pattern) => pattern.test(error));
}

export function getPipelineStepStates(
  status: ProcessingStatus,
  stage: JobStage,
  hasAnalysis: boolean,
): StepState[] {
  if (status === 'completed') {
    return ['done', 'done', 'done', 'done', 'done'];
  }

  // Indexing is stage index 3 (Uploaded=0, Extracting=1, Analysing=2, Indexing=3, Completed=4)
  if (hasAnalysis) {
    if (status === 'failed') {
      return ['done', 'done', 'done', 'failed', 'pending'];
    }
    return ['done', 'done', 'done', status === 'queued' ? 'queued' : 'active', 'pending'];
  }

  if (status === 'queued') {
    return ['done', 'queued', 'pending', 'pending', 'pending'];
  }

  const stageIndex = stage === 'analyzing' ? 2 : stage === 'indexing' ? 3 : 1;
  return [0, 1, 2, 3, 4].map((idx) => {
    if (idx < stageIndex) return 'done';
    if (idx === stageIndex) return status === 'failed' ? 'failed' : 'active';
    return 'pending';
  });
}

export function getFailureBanner(
  stage: JobStage,
  error: string | null,
  hasAnalysis: boolean,
): FailureBannerInfo {
  if (stage === 'indexing' || hasAnalysis) {
    return {
      title: "Analysis is ready, but this meeting isn't searchable yet.",
      detail: error || 'Analysis ready — indexing not finished.',
      actionKind: 'retry',
      buttonLabel: 'Retry indexing',
    };
  }

  if (stage === 'analyzing') {
    return {
      title: 'Analysis failed. No summary or action items yet.',
      detail: error,
      actionKind: 'retry',
      buttonLabel: 'Retry',
    };
  }

  const permanent = isPermanentExtractionError(error);
  return {
    title: "Couldn't read this file",
    detail:
      error || 'Extraction failed unexpectedly. Try again or upload a different .txt file.',
    actionKind: permanent ? 'upload' : 'retry',
    buttonLabel: permanent ? 'Upload a different file' : 'Retry',
  };
}

const stageLabels: Record<Exclude<JobStage, null>, string> = {
  extracting: 'Extracting',
  analyzing: 'Analysing',
  indexing: 'Indexing',
};

export function getBadgePresentation(
  status: ProcessingStatus,
  stage?: JobStage,
  hasAnalysis = false,
): BadgePresentation {
  if (status === 'completed') {
    return { label: 'Completed', tone: 'emerald', pulse: false };
  }

  if (status === 'failed') {
    if (hasAnalysis || stage === 'indexing') {
      return {
        label: 'Analysis ready — indexing not finished',
        tone: 'rose',
        pulse: false,
      };
    }
    return { label: 'Failed', tone: 'rose', pulse: false };
  }

  if (hasAnalysis) {
    return { label: 'Analysis ready — indexing', tone: 'amber', pulse: true };
  }

  if (status === 'processing') {
    return {
      label: stage ? stageLabels[stage] : 'Processing',
      tone: 'amber',
      pulse: true,
    };
  }

  return { label: 'Queued', tone: 'amber', pulse: false };
}
