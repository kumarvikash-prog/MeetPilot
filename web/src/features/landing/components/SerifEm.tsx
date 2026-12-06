import type { CSSProperties, ReactNode } from 'react';

type Props = {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
};

export function SerifEm({ children, className = '', style }: Props) {
  return (
    <em
      className={`inline-block font-serif italic font-normal tracking-[-0.02em] ${className}`.trim()}
      style={style}
    >
      {children}
    </em>
  );
}
