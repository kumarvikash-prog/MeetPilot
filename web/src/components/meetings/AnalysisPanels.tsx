import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  FileText,
  Info,
  ListChecks,
  Quote,
  Sparkles,
} from 'lucide-react';
import type {
  JobStage,
  MeetingActionItem,
  MeetingAnalysis,
  MeetingDecision,
  ProcessingStatus,
} from '../../types/meeting.ts';
import type { TaskStatus } from '../../types/task.ts';
import type { TeamMember, TeamRole } from '../../types/workspace.ts';
import {
  getActionItemSummaryCounts,
  getAnalysisUnavailableCopy,
  getEvidenceBadgeInfo,
  getSummaryActionItemBadge,
} from './analysisHelpers.ts';
import { ActionItemReviewCard } from './ActionItemReviewCard.tsx';

export function EvidenceBadge({ evidenceVerified }: { evidenceVerified: boolean }) {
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

export function TranscriptQuoteBlock({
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
      className={`mx-0 w-full rounded-lg px-3.5 py-2.5 ${
        evidenceVerified ? 'bg-slate-50/90' : 'bg-rose-50/60'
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

const SUMMARY_PILL_CLASSES = {
  amber: 'border-amber-200/80 bg-amber-50 text-amber-800',
  emerald: 'border-emerald-200/80 bg-emerald-50 text-emerald-800',
  rose: 'border-rose-200/80 bg-rose-50 text-rose-800',
  indigo: 'border-indigo-200/80 bg-indigo-50 text-indigo-700',
  slate: 'border-slate-200 bg-slate-100 text-slate-700',
} as const;

export function SummaryPanel({
  analysis,
  actionItems = [],
  onOpenActionItems,
}: {
  analysis: MeetingAnalysis;
  actionItems?: MeetingActionItem[];
  onOpenActionItems?: () => void;
}) {
  const counts = getActionItemSummaryCounts(actionItems);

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

        <div className="border-t border-slate-100 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 className="text-sm font-semibold text-slate-900">
                Action items &amp; tasks ({counts.total})
              </h3>
              {counts.total > 0 && (
                <p className="text-xs text-slate-500 tabular-nums">
                  {counts.pending} pending · {counts.approved} approved · {counts.converted} converted
                  {counts.converted > 0 && (
                    <span>
                      {' '}
                      ({counts.tasksCompleted} completed
                      {counts.tasksInProgress > 0 ? `, ${counts.tasksInProgress} in progress` : ''})
                    </span>
                  )}
                </p>
              )}
            </div>

            {onOpenActionItems && counts.total > 0 && (
              <button
                type="button"
                onClick={onOpenActionItems}
                className="mp-btn-press inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <span>Review items</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {actionItems.length === 0 ? (
            <p className="mt-2.5 text-sm text-slate-500">
              No action items were proposed for this meeting.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
              {actionItems.map((item) => {
                const badge = getSummaryActionItemBadge(item);
                const isTaskCompleted =
                  Boolean(item.convertedTaskId) && item.convertedTaskStatus === 'completed';

                return (
                  <li
                    key={item.id}
                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 py-2.5"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 shrink-0 rounded-full ${badge.dotClass}`}
                      />
                      <span
                        className={`truncate text-xs sm:text-sm font-medium ${
                          isTaskCompleted ? 'text-slate-500 line-through' : 'text-slate-800'
                        }`}
                        title={item.title}
                      >
                        {item.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 pl-4 sm:pl-0">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${SUMMARY_PILL_CLASSES[badge.tone]}`}
                      >
                        {badge.label}
                      </span>
                      {item.convertedTaskId && (
                        <Link
                          to={`/tasks?taskId=${item.convertedTaskId}`}
                          aria-label={`View task for ${item.title}`}
                          className="mp-btn-press inline-flex items-center gap-0.5 rounded-md px-1.5 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                        >
                          <span>Task</span>
                          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  </li>
                );
              })}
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
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-2.5">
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
                <div className="order-first sm:order-last shrink-0">
                  <EvidenceBadge evidenceVerified={decision.evidenceVerified} />
                </div>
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
  teamMembers = [],
  currentUserId,
  currentRole,
  onItemUpdated,
  onItemConverted,
}: {
  actionItems: MeetingActionItem[];
  teamMembers?: TeamMember[];
  currentUserId?: string;
  currentRole?: TeamRole | null;
  onItemUpdated?: (updated: MeetingActionItem) => void;
  onItemConverted?: (actionItemId: string, taskId: string, taskStatus: TaskStatus) => void;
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

  const counts = getActionItemSummaryCounts(actionItems);

  return (
    <section aria-labelledby="action-items-panel-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <h2
          id="action-items-panel-heading"
          className="text-sm font-semibold text-slate-900"
        >
          Action items ({counts.total})
        </h2>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-600 tabular-nums">
          <span>{counts.pending} pending</span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span>{counts.approved} approved</span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span>{counts.converted} converted</span>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/90 px-3.5 py-2.5 text-xs text-slate-600">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
        <p className="max-w-[70ch] leading-relaxed">
          Review, edit, and approve proposed items before converting them into team tasks.
          Transcript owner hints stay informational until you assign a team member.
        </p>
      </div>

      <ul className="space-y-3">
        {actionItems.map((item) => (
          <li key={item.id}>
            <ActionItemReviewCard
              item={item}
              teamMembers={teamMembers}
              currentUserId={currentUserId}
              currentRole={currentRole}
              onItemUpdated={onItemUpdated ?? (() => {})}
              onItemConverted={onItemConverted ?? (() => {})}
            />
          </li>
        ))}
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
