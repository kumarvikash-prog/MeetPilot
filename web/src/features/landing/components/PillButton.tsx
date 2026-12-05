import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from '../icons';

type Variant = 'violet' | 'black' | 'white' | 'outline-dark' | 'outline-light';

type Props = {
  href: string;
  variant: Variant;
  size?: 'md' | 'lg';
  arrow?: boolean;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
};

const VARIANT_CLASSES: Record<Variant, string> = {
  violet: 'bg-violet text-white',
  white: 'bg-white text-ink',
  black: 'bg-ink text-white',
  'outline-dark': 'border-[1.5px] border-ink text-ink bg-transparent',
  'outline-light': 'border-[1.5px] border-white/70 text-white bg-transparent',
};

const CAP_CLASSES: Record<Variant, string> = {
  violet: 'bg-white text-ink',
  white: 'bg-ink text-white',
  black: 'bg-white text-ink',
  'outline-dark': 'bg-ink text-white',
  'outline-light': 'bg-white text-ink',
};

export function PillButton({
  href,
  variant,
  size = 'lg',
  arrow = false,
  children,
  className = '',
  style,
}: Props) {
  const sizeClasses =
    size === 'md'
      ? arrow
        ? 'min-h-[46px] pl-5 pr-1.5 py-1.5 gap-3 text-[15px]'
        : 'min-h-[46px] px-5 py-3 text-[15px]'
      : arrow
        ? 'min-h-[58px] pl-[26px] pr-1.5 py-1.5 gap-[18px] text-base'
        : 'min-h-[58px] px-[26px] py-4 text-base';

  const classes = [
    'mp-btn inline-flex items-center justify-center rounded-full font-semibold no-underline leading-none whitespace-nowrap',
    VARIANT_CLASSES[variant],
    sizeClasses,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      <span>{children}</span>
      {arrow && (
        <span
          className={`w-[46px] h-[46px] rounded-full inline-flex items-center justify-center shrink-0 ${CAP_CLASSES[variant]}`}
          aria-hidden="true"
        >
          <ArrowRight size={20} className="mp-arrow" />
        </span>
      )}
    </>
  );

  if (href.startsWith('/')) {
    return (
      <Link to={href} className={classes} style={style}>
        {content}
      </Link>
    );
  }

  return (
    <a href={href} className={classes} style={style}>
      {content}
    </a>
  );
}
