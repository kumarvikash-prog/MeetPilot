import type { ReactNode } from 'react';

type Tone = 'lime' | 'violet';

type Props = {
  tone?: Tone;
  children: ReactNode;
  className?: string;
};

const TONE_CLASSES: Record<Tone, string> = {
  lime: 'bg-lime text-lime-ink',
  violet: 'bg-violet-soft text-violet-ink',
};

export function CitationPill({ tone = 'lime', children, className = '' }: Props) {
  return (
    <span
      className={`inline-flex items-center font-mono text-[11px] font-semibold leading-none rounded-full px-[9px] py-[5px] whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`.trim()}
    >
      {children}
    </span>
  );
}
