import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  FileText,
  History,
  Info,
  Loader2,
  RotateCw,
} from 'lucide-react';
import type { AskCitation } from '../../types/ask.ts';
import { formatLongDate, formatRelativeTime } from '../../utils/date.ts';
import { AskCitationList } from './AskCitationList.tsx';
import { getThinkingStageLabel } from './askHelpers.ts';

export interface AskTurnDisplayData {
  id: string;
  question: string;
  scopeTitle?: string | null;
  status: 'loading' | 'done' | 'error';
  answerable?: boolean;
  answer?: string;
  citations?: AskCitation[];
  historyId?: string;
  createdAt?: string;
  errorMessage?: string;
  canWidenToAllMeetings?: boolean;
}

interface AskChatTurnProps {
  turn: AskTurnDisplayData;
  elapsedSeconds?: number;
  onRetry?: () => void;
  onWidenToAllMeetings?: () => void;
  isSavedSnapshot?: boolean;
}

export function AskChatTurn({
  turn,
  elapsedSeconds = 0,
  onRetry,
  onWidenToAllMeetings,
  isSavedSnapshot = false,
}: AskChatTurnProps) {
  const showSlowWarning = turn.status === 'loading' && elapsedSeconds >= 4;

  return (
    <div className="space-y-4">
      {/* User Prompt Bubble */}
      <div className="flex justify-end">
        <div className="max-w-[88%] sm:max-w-[78%] space-y-1">
          <div className="rounded-2xl rounded-tr-sm bg-indigo-600 px-4 py-2.5 text-sm leading-relaxed text-white">
            <p className="whitespace-pre-wrap break-words">{turn.question}</p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 px-1 text-[11px] text-slate-500">
            {turn.scopeTitle && (
              <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">
                <FileText className="h-3 w-3 text-indigo-600" aria-hidden="true" />
                <span className="max-w-[180px] truncate">{turn.scopeTitle}</span>
              </span>
            )}
            {turn.createdAt && (
              <span title={formatLongDate(turn.createdAt)} className="tabular-nums">
                {formatRelativeTime(turn.createdAt)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Assistant Grounded Turn */}
      <div className="flex items-start gap-3">
        <img
          src="/logo.png"
          alt="MeetPilot"
          className="mt-0.5 h-7 w-7 shrink-0 rounded-lg border border-slate-200 bg-white p-0.5 object-contain"
        />

        <div className="min-w-0 flex-1 space-y-3">
          {turn.status === 'loading' ? (
            <div className="space-y-3 pt-0.5">
              <div
                aria-live="polite"
                className="inline-flex items-center gap-2 text-xs font-medium text-slate-700"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" aria-hidden="true" />
                <span>{getThinkingStageLabel(elapsedSeconds)}</span>
              </div>

              {showSlowWarning && (
                <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Waking the AI service after idle—first request can take up to a minute.
                  </span>
                </div>
              )}

              <div aria-hidden="true" className="max-w-xl space-y-2 pt-1 animate-pulse">
                <div className="h-3.5 w-full rounded bg-slate-200/80" />
                <div className="h-3.5 w-11/12 rounded bg-slate-200/80" />
                <div className="h-3.5 w-3/4 rounded bg-slate-100" />
              </div>
            </div>
          ) : turn.status === 'error' ? (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50/50 p-4">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <div className="space-y-2.5">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      Could not answer this question
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                      {turn.errorMessage}
                    </p>
                  </div>
                  {onRetry && (
                    <button
                      type="button"
                      onClick={onRetry}
                      className="mp-btn-press inline-flex min-h-[34px] sm:min-h-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Try again</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="mp-panel-enter space-y-3.5">
              {/* Status Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      turn.answerable
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        turn.answerable ? 'bg-emerald-500' : 'bg-slate-400'
                      }`}
                    />
                    {turn.answerable ? 'Grounded answer' : 'No evidence found'}
                  </span>
                </div>

                {!isSavedSnapshot && turn.historyId && (
                  <Link
                    to={`/ask/history/${turn.historyId}`}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    <History className="h-3 w-3" aria-hidden="true" />
                    <span>Saved in history</span>
                  </Link>
                )}
              </div>

              {/* Response Body */}
              {turn.answerable ? (
                <p className="max-w-[65ch] whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                  {turn.answer}
                </p>
              ) : (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-slate-900">{turn.answer}</p>
                      <p className="max-w-[65ch] text-xs leading-relaxed text-slate-600">
                        Only indexed passages from completed meetings are searched, and MeetPilot
                        abstains rather than guessing when direct evidence is missing.
                      </p>
                    </div>
                  </div>
                  {turn.canWidenToAllMeetings && onWidenToAllMeetings && (
                    <div className="sm:pl-6">
                      <button
                        type="button"
                        onClick={onWidenToAllMeetings}
                        className="mp-btn-press inline-flex min-h-[34px] sm:min-h-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        <span>Search all completed meetings</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Compact Expandable Sources */}
              {turn.answerable && turn.citations && turn.citations.length > 0 && (
                <AskCitationList citations={turn.citations} />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
