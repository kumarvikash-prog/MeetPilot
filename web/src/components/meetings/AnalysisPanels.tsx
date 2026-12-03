import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  FileText,
  Info,
  ListChecks,
  Quote,
  Sparkles,
  User,
} from 'lucide-react';
import type {
  JobStage,
  MeetingActionItem,
  MeetingAnalysis,
  MeetingDecision,
  ProcessingStatus,
} from '../../types/meeting.ts';
import {
  formatActionDueDate,
  formatSuggestedOwner,
  getAnalysisUnavailableCopy,
  getEvidenceBadgeInfo,
} from './analysisHelpers.ts';

function EvidenceBadge({ evidenceVerified }: { evidenceVerified: boolean }) {
  const badge = getEvidenceBadgeInfo(evidenceVerified);
  const isVerified = badge.tone === 'emerald';

  return (
    <span
      title={badge.title}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
        isVerified
          ? 'border-emerald-200/70 bg-emerald-50 text-emerald-700'
          : 'border-rose-200/70 bg-rose-50 text-rose-700'
      }`}
    >
      {isVerified ? (
        <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : (
        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
      )}
      <span>{badge.label}</span>
    </span>
  );
}

function TranscriptQuoteBlock({
  excerpt,
  evidenceVerified,
}: {
  excerpt: string;
  evidenceVerified: boolean;
}) {
  const trimmed = excerpt.trim();
  if (!trimmed) {
    return (
      <p className="text-xs italic text-slate-500">
        No transcript quote recorded for this item.
      </p>
    );
  }

  return (
    <figure
      className={`rounded-lg border px-3.5 py-2.5 ${
        evidenceVerified
          ? 'border-slate-200/80 bg-slate-50/75'
          : 'border-rose-200/80 bg-rose-50/35'
      }`}
    >
      <div className="flex items-start gap-2">
        <Quote
          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
            evidenceVerified ? 'text-slate-400' : 'text-rose-400'
          }`}
          aria-hidden="true"
        />
        <blockquote className="max-w-[65ch] text-xs leading-relaxed text-slate-700 sm:text-[13px]">
          &ldquo;{trimmed}&rdquo;
        </blockquote>
      </div>
      {!evidenceVerified && (
        <figcaption className="mt-1.5 pl-5 text-[11px] text-rose-700">
          Quote could not be verified verbatim against the transcript.
        </figcaption>
      )}
    </figure>
  );
}

export function SummaryPanel({ analysis }: { analysis: MeetingAnalysis }) {
  return (
    <section
      aria-labelledby="summary-panel-heading"
      className="overflow-hidden rounded-xl border border-slate-200 bg-white"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/75 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          <h2
            id="summary-panel-heading"
            className="text-sm font-semibold text-slate-900"
          >
            Executive summary
          </h2>
        </div>
      </div>

      <div className="space-y-6 p-5 sm:p-6">
        <p className="max-w-[65ch] whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
          {analysis.summary.trim() || 'No summary text was produced for this meeting.'}
        </p>

        <div className="border-t border-slate-100 pt-5">
          <h3 className="text-sm font-semibold text-slate-900">
            Key points ({analysis.keyPoints.length})
          </h3>

          {analysis.keyPoints.length === 0 ? (
            <p className="mt-2.5 text-sm text-slate-500">
              No key points were listed in this analysis.
            </p>
          ) : (
            <ul className="mt-3 max-w-[65ch] space-y-2.5">
              {analysis.keyPoints.map((point, index) => (
                <li
                  key={`${index}-${point.text.slice(0, 24)}`}
                  className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700"
                >
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500"
                  />
                  <span>{point.text}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

export function DecisionsPanel({ decisions }: { decisions: MeetingDecision[] }) {
  if (decisions.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 className="mt-3 text-sm font-semibold text-slate-900">
          No decisions recorded
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
          AI analysis did not identify any explicit decisions in this meeting transcript.
        </p>
      </div>
    );
  }

  return (
    <section aria-labelledby="decisions-panel-heading" className="space-y-3">
      <div className="flex items-center justify-between px-0.5">
        <h2 id="decisions-panel-heading" className="text-sm font-semibold text-slate-900">
          Decisions captured ({decisions.length})
        </h2>
      </div>

      <ul className="space-y-3">
        {decisions.map((decision) => (
          <li key={decision.id}>
            <article className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2.5">
                <div className="max-w-[65ch] space-y-1">
                  <p className="text-sm font-medium leading-snug text-slate-900">
                    {decision.title}
                  </p>
                  {decision.description?.trim() && (
                    <p className="text-xs leading-relaxed text-slate-600">
                      {decision.description}
                    </p>
                  )}
                </div>
                <EvidenceBadge evidenceVerified={decision.evidenceVerified} />
              </div>

              <TranscriptQuoteBlock
                excerpt={decision.sourceExcerpt}
                evidenceVerified={decision.evidenceVerified}
              />
            </article>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ActionItemsPanel({
  actionItems,
}: {
  actionItems: MeetingActionItem[];
}) {
  if (actionItems.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <ListChecks className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 className="mt-3 text-sm font-semibold text-slate-900">
          No action items proposed
        </h2>
        <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
          AI analysis did not extract any proposed tasks or follow-ups from this transcript.
        </p>
      </div>
    );
  }

  return (
    <section aria-labelledby="action-items-panel-heading" className="space-y-3">
      <div className="flex items-center justify-between px-0.5">
        <h2
          id="action-items-panel-heading"
          className="text-sm font-semibold text-slate-900"
        >
          Proposed action items ({actionItems.length})
        </h2>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/90 px-3.5 py-2.5 text-xs text-slate-600">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
        <p className="max-w-[70ch] leading-relaxed">
          These are AI-proposed items for review. Owner names come directly from the
          transcript and are not assigned to team accounts yet.
        </p>
      </div>

      <ul className="space-y-3">
        {actionItems.map((item) => {
          const owner = formatSuggestedOwner(item.suggestedOwnerText);
          const formattedDate = formatActionDueDate(item.dueDate);

          return (
            <li key={item.id}>
              <article className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="max-w-[65ch] space-y-1">
                    <p className="text-sm font-medium leading-snug text-slate-900">
                      {item.title}
                    </p>
                    {item.description?.trim() && (
                      <p className="text-xs leading-relaxed text-slate-600">
                        {item.description}
                      </p>
                    )}
                  </div>
                  <EvidenceBadge evidenceVerified={item.evidenceVerified} />
                </div>

                <dl className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <dt className="text-slate-500">Suggested owner:</dt>
                    <dd className={owner.isSpecified ? 'font-medium text-slate-800' : 'text-slate-500'}>
                      {owner.label}
                      {owner.isSpecified && (
                        <span className="ml-1 font-normal text-slate-500">(unassigned)</span>
                      )}
                    </dd>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Calendar
                      className="h-3.5 w-3.5 shrink-0 text-slate-400"
                      aria-hidden="true"
                    />
                    <dt className="text-slate-500">Due date:</dt>
                    <dd className={formattedDate ? 'font-medium text-slate-800' : 'text-slate-500'}>
                      {formattedDate ?? 'No date stated'}
                    </dd>
                  </div>
                </dl>

                <TranscriptQuoteBlock
                  excerpt={item.sourceExcerpt}
                  evidenceVerified={item.evidenceVerified}
                />
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function AnalysisUnavailablePanel({
  status,
  stage,
  onViewTranscript,
}: {
  status: ProcessingStatus;
  stage: JobStage;
  onViewTranscript: () => void;
}) {
  const copy = getAnalysisUnavailableCopy(status, stage);

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white px-6 py-10 text-center">
      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
        <Sparkles className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="mx-auto max-w-md space-y-1">
        <h2 className="text-sm font-semibold text-slate-900">{copy.title}</h2>
        <p className="text-xs leading-relaxed text-slate-500">{copy.description}</p>
      </div>
      <button
        type="button"
        onClick={onViewTranscript}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-[background-color,transform] duration-150 hover:bg-slate-50 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        <FileText className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
        View transcript
      </button>
    </div>
  );
}
