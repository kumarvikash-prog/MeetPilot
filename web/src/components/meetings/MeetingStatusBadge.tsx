import type { JobStage, ProcessingStatus } from '../../types/meeting.ts';
import { getBadgePresentation } from './meetingStatus.ts';

interface MeetingStatusBadgeProps {
  status: ProcessingStatus;
  stage?: JobStage;
  hasAnalysis?: boolean;
}

const toneClasses = {
  emerald: {
    pill: 'bg-emerald-50 border-emerald-200/70 text-emerald-700',
    dot: 'bg-emerald-600',
  },
  rose: {
    pill: 'bg-rose-50 border-rose-200/70 text-rose-700',
    dot: 'bg-rose-600',
  },
  amber: {
    pill: 'bg-amber-50 border-amber-200/70 text-amber-800',
    dot: 'bg-amber-500',
  },
} as const;

export function MeetingStatusBadge({
  status,
  stage,
  hasAnalysis = false,
}: MeetingStatusBadgeProps) {
  const { label, tone, pulse } = getBadgePresentation(status, stage, hasAnalysis);
  const styles = toneClasses[tone];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles.pill}`}
    >
      <span
        aria-hidden="true"
        className={`w-1.5 h-1.5 rounded-full shrink-0 ${styles.dot} ${
          pulse ? 'animate-pulse motion-reduce:animate-none' : ''
        }`}
      />
      <span>{label}</span>
    </span>
  );
}
