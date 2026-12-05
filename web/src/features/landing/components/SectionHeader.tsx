import type { ReactNode } from 'react';
import { Tag, type TagTone } from './Tag';

type TagItem = {
  label: string;
  tone: TagTone;
};

type Props = {
  headingId: string;
  title: ReactNode;
  lead: ReactNode;
  tags?: readonly TagItem[];
  align?: 'split' | 'center';
  titleClassName?: string;
  leadClassName?: string;
};

export function SectionHeader({
  headingId,
  title,
  lead,
  tags,
  align = 'split',
  titleClassName = '',
  leadClassName = '',
}: Props) {
  if (align === 'center') {
    return (
      <div className="text-center">
        {tags && tags.length > 0 && (
          <div className="flex justify-center gap-2 flex-wrap mb-[22px]">
            {tags.map((tag) => (
              <Tag key={tag.label} tone={tag.tone}>
                {tag.label}
              </Tag>
            ))}
          </div>
        )}
        <h2
          id={headingId}
          className={`mx-auto text-[clamp(36px,5vw,66px)] leading-[1.02] font-medium tracking-[-0.045em] text-ink ${titleClassName}`.trim()}
        >
          {title}
        </h2>
        <p
          className={`mt-[22px] mx-auto text-[19px] leading-[1.6] text-ink-2 ${leadClassName}`.trim()}
        >
          {lead}
        </p>
      </div>
    );
  }

  return (
    <div>
      {tags && tags.length > 0 && (
        <div className="flex gap-2 flex-wrap mb-[22px]">
          {tags.map((tag) => (
            <Tag key={tag.label} tone={tag.tone}>
              {tag.label}
            </Tag>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-x-16 gap-y-6 justify-between items-end">
        <h2
          id={headingId}
          className={`text-[clamp(36px,5vw,64px)] leading-[1.02] font-medium tracking-[-0.045em] text-ink ${titleClassName}`.trim()}
        >
          {title}
        </h2>
        <p
          className={`text-[17px] leading-[1.65] text-ink-2 ${leadClassName}`.trim()}
        >
          {lead}
        </p>
      </div>
    </div>
  );
}
