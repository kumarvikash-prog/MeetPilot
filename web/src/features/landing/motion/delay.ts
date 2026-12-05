import type { CSSProperties } from 'react';

export const d = (ms: number, extra?: CSSProperties): CSSProperties =>
  ({ '--d': `${ms}ms`, ...extra }) as CSSProperties;

export const sd = (ms: number, step = 80, extra?: CSSProperties): CSSProperties =>
  ({ '--sd': `${ms}ms`, '--step': `${step}ms`, ...extra }) as CSSProperties;

export const mark = (color: string, ms: number, extra?: CSSProperties): CSSProperties =>
  ({ '--mark': color, '--d': `${ms}ms`, ...extra }) as CSSProperties;

export const strike = (color: string | undefined, ms: number): CSSProperties =>
  ({ ...(color ? { '--strike': color } : {}), '--d': `${ms}ms` }) as CSSProperties;
