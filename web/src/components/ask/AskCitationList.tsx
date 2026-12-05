import { Link } from 'react-router-dom';
import { ArrowUpRight, Calendar, FileText, Quote } from 'lucide-react';
import type { AskCitation } from '../../types/ask.ts';
import { formatShortDate } from '../../utils/date.ts';
import { getCitationCountLabel } from './askHelpers.ts';

interface AskCitationListProps {
  citations: ReadonlyArray<AskCitation>;
}

export function AskCitationList({ citations }: AskCitationListProps) {
  if (citations.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="citations-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 id="citations-heading" className="text-xs font-semibold text-slate-900">
          Sources
        </h3>
        <span className="text-xs font-medium text-slate-500 tabular-nums">
          {getCitationCountLabel(citations.length)}
        </span>
      </div>

      <ul className="space-y-3">
        {citations.map((citation, index) => (
          <li
            key={`${citation.chunkId}-${index}`}
            className="mp-card-interactive rounded-xl border border-slate-200 bg-white p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <FileText className="h-3.5 w-3.5 shrink-0 text-indigo-600" aria-hidden="true" />
                  <span className="truncate">{citation.meetingTitle}</span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                  <Calendar className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                  <span>{formatShortDate(citation.meetingDate)}</span>
                </div>
              </div>

              <Link
                to={citation.link}
                className="mp-btn-press inline-flex min-h-[36px] sm:min-h-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 shrink-0"
              >
                <span>Open meeting</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              </Link>
            </div>

            <figure className="mt-3 rounded-lg bg-slate-50/90 px-3.5 py-2.5">
              <div className="flex items-start gap-2">
                <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <blockquote className="max-w-[65ch] text-xs leading-relaxed text-slate-700 sm:text-[13px]">
                  &ldquo;{citation.excerpt.trim()}&rdquo;
                </blockquote>
              </div>
            </figure>
          </li>
        ))}
      </ul>
    </section>
  );
}
