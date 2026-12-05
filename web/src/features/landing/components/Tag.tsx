import type { ReactNode } from 'react';

export type TagTone = 'lime' | 'violet' | 'peach';

type Props = {
  tone: TagTone;
  children: ReactNode;
  className?: string;
};

const TONE_CLASSES: Record<TagTone, string> = {
  lime: 'bg-lime-soft text-lime-ink border-lime-line',
  violet: 'bg-violet-soft text-violet-ink border-lavender',
  peach: 'bg-peach text-peach-ink border-peach-line',
};

export function Tag({ tone, children, className = '' }: Props) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-3.5 py-2 text-xs font-bold uppercase tracking-[0.04em] leading-none border ${TONE_CLASSES[tone]} ${className}`.trim()}
    >
      {children}
    </span>
  );
}
