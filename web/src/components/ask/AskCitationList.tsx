import { useState, useId } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Calendar, ChevronDown, ChevronUp, FileText } from 'lucide-react';
import type { AskCitation } from '../../types/ask.ts';
import { formatShortDate } from '../../utils/date.ts';
import { getCitationCountLabel, isLongCitationExcerpt } from './askHelpers.ts';

interface AskCitationListProps {
  citations: ReadonlyArray<AskCitation>;
}

export function AskCitationList({ citations }: AskCitationListProps) {
  const headingId = useId();
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});

  if (citations.length === 0) {
    return null;
  }

  const citationKeys = citations.map((c, idx) => `${c.chunkId}-${idx}`);
  const hasAnyLongExcerpt = citations.some((c) => isLongCitationExcerpt(c.excerpt));
  const allLongExpanded =
    hasAnyLongExcerpt &&
    citations.every(
      (c, idx) => !isLongCitationExcerpt(c.excerpt) || Boolean(expandedKeys[citationKeys[idx]]),
    );

  const toggleOne = (key: string) => {
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleAll = () => {
    const nextState = !allLongExpanded;
    const next: Record<string, boolean> = {};
    citationKeys.forEach((key) => {
      next[key] = nextState;
    });
    setExpandedKeys(next);
  };

  return (
    <section aria-labelledby={headingId} className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 id={headingId} className="text-xs font-semibold text-slate-800">
            Sources
          </h3>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
            {getCitationCountLabel(citations.length)}
          </span>
        </div>

        {hasAnyLongExcerpt && citations.length > 1 && (
          <button
            type="button"
            onClick={toggleAll}
            className="text-[11px] font-medium text-indigo-600 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded px-1.5 py-0.5"
          >
            {allLongExpanded ? 'Collapse excerpts' : 'Expand all excerpts'}
          </button>
        )}
      </div>

      <ul className="space-y-2">
        {citations.map((citation, index) => {
          const key = citationKeys[index];
          const longExcerpt = isLongCitationExcerpt(citation.excerpt);
          const isExpanded = !longExcerpt || Boolean(expandedKeys[key]);
          const trimmedExcerpt = citation.excerpt.trim();

          return (
            <li
              key={key}
              className="rounded-lg border border-slate-200/90 bg-slate-50/70 px-3.5 py-2.5 transition-colors hover:border-slate-300/90"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-indigo-100/80 text-[11px] font-semibold text-indigo-700 tabular-nums"
                  >
                    {index + 1}
                  </span>
                  <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                  <span className="truncate text-xs font-semibold text-slate-900">
                    {citation.meetingTitle}
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-1 shrink-0 text-[11px] text-slate-500 tabular-nums">
                    <Calendar className="h-3 w-3 text-slate-400" aria-hidden="true" />
                    {formatShortDate(citation.meetingDate)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {longExcerpt && (
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleOne(key)}
                      className="mp-btn-press inline-flex min-h-[32px] sm:min-h-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      <span>{isExpanded ? 'Hide quote' : 'Read quote'}</span>
                      {isExpanded ? (
                        <ChevronUp className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3 w-3" aria-hidden="true" />
                      )}
                    </button>
                  )}

                  <Link
                    to={citation.link}
                    className="mp-btn-press inline-flex min-h-[32px] sm:min-h-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    <span>Open meeting</span>
                    <ArrowUpRight className="h-3 w-3 text-slate-500" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              <div className="mt-1 sm:hidden flex items-center gap-1 text-[11px] text-slate-500 tabular-nums">
                <Calendar className="h-3 w-3 text-slate-400" aria-hidden="true" />
                <span>{formatShortDate(citation.meetingDate)}</span>
              </div>

              <blockquote
                className={`mt-2 border-l border-slate-300 pl-3 text-xs leading-relaxed text-slate-600 max-w-[65ch] ${
                  isExpanded ? 'whitespace-pre-line' : 'line-clamp-2'
                }`}
              >
                &ldquo;{trimmedExcerpt}&rdquo;
              </blockquote>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
