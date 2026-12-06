import type { CSSProperties } from 'react';
import type { Person } from '../content';

export type AvatarSize = 20 | 22 | 24 | 26 | 28 | 30 | 34 | 36;

type AvatarProps = {
  person: Person;
  size?: AvatarSize;
  ring?: boolean;
  className?: string;
};

const SIZE_CLASSES: Record<AvatarSize, string> = {
  20: 'w-5 h-5 text-[8px]',
  22: 'w-[22px] h-[22px] text-[9px]',
  24: 'w-6 h-6 text-[9px]',
  26: 'w-[26px] h-[26px] text-[10px]',
  28: 'w-7 h-7 text-[10px]',
  30: 'w-[30px] h-[30px] text-[10px]',
  34: 'w-[34px] h-[34px] text-[11px]',
  36: 'w-9 h-9 text-xs',
};

const TONE_CLASSES: Record<Person['tone'], string> = {
  peach: 'bg-peach text-peach-ink',
  lavender: 'bg-lavender text-violet-ink',
  lime: 'bg-lime-soft text-lime-ink-2',
  ink: 'bg-ink text-white',
};

export function Avatar({ person, size = 30, ring = false, className = '' }: AvatarProps) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full font-bold leading-none select-none shrink-0 ${SIZE_CLASSES[size]} ${TONE_CLASSES[person.tone]} ${ring ? 'border-2 border-white' : ''} ${className}`.trim()}
      title={person.fullName ?? person.name}
    >
      {person.initials}
    </span>
  );
}

type AvatarStackProps = {
  people: readonly Person[];
  size?: AvatarSize;
  overlapClassName?: string;
  className?: string;
  style?: CSSProperties;
};

export function AvatarStack({
  people,
  size = 30,
  overlapClassName = '-ml-[9px]',
  className = '',
  style,
}: AvatarStackProps) {
  return (
    <span className={`inline-flex items-center ${className}`.trim()} style={style}>
      {people.map((person, index) => (
        <Avatar
          key={person.initials}
          person={person}
          size={size}
          ring
          className={index === 0 ? '' : overlapClassName}
        />
      ))}
    </span>
  );
}
