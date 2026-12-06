import type { CSSProperties, ReactNode } from 'react';

export type StatusTone = 'proposed' | 'approved' | 'dismissed' | 'ready' | 'analysing' | 'todo';

type Props = {
  status: StatusTone;
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
};

const STATUS_CLASSES: Record<StatusTone, string> = {
  proposed: 'bg-peach text-peach-ink',
  approved: 'bg-violet-soft text-violet-ink',
  dismissed: 'bg-ground text-ink-2',
  ready: 'bg-lime-soft text-lime-ink',
  analysing: 'bg-peach text-peach-ink',
  todo: 'bg-violet-soft text-violet-ink',
};

const DEFAULT_LABELS: Record<StatusTone, string> = {
  proposed: 'Proposed',
  approved: 'Approved',
  dismissed: 'Dismissed',
  ready: 'Ready',
  analysing: 'Analysing',
  todo: 'To do',
};

export function StatusChip({ status, children, className = '', style }: Props) {
  return (
    <span
      className={`inline-flex items-center flex-none rounded-full px-[9px] py-[5px] text-[11px] font-bold leading-none whitespace-nowrap ${STATUS_CLASSES[status]} ${className}`.trim()}
      style={style}
    >
      {children ?? DEFAULT_LABELS[status]}
    </span>
  );
}
