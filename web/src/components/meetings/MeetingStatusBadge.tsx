import type { JobStage, ProcessingStatus } from '../../types/meeting.ts';

interface MeetingStatusBadgeProps {
  status: ProcessingStatus;
  stage?: JobStage;
}

const stageLabels: Record<Exclude<JobStage, null>, string> = {
  extracting: 'Extracting',
  analyzing: 'Analysing',
  indexing: 'Indexing',
};

export function MeetingStatusBadge({ status, stage }: MeetingStatusBadgeProps) {
  if (status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200/70 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
        <span>Completed</span>
      </span>
    );
  }

  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200/70 px-2.5 py-0.5 text-xs font-medium text-rose-700">
        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-rose-600 shrink-0" />
        <span>Failed</span>
      </span>
    );
  }

  if (status === 'processing') {
    const label = stage ? stageLabels[stage] : 'Processing';
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200/70 px-2.5 py-0.5 text-xs font-medium text-amber-800">
        <span
          aria-hidden="true"
          className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse motion-reduce:animate-none shrink-0"
        />
        <span>{label}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200/70 px-2.5 py-0.5 text-xs font-medium text-amber-800">
      <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
      <span>Queued</span>
    </span>
  );
}
