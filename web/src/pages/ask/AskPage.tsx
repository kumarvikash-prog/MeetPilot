import {
  useState,
  useEffect,
  useRef,
  useId,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Clock,
  FileText,
  History,
  Info,
  Loader2,
  RotateCw,
  X,
} from 'lucide-react';
import { askApi } from '../../api/ask.ts';
import { ApiClientError } from '../../api/client.ts';
import type { AskResponse } from '../../types/ask.ts';
import { AskSubNav } from '../../components/ask/AskSubNav.tsx';
import { AskCitationList } from '../../components/ask/AskCitationList.tsx';
import {
  ASK_QUESTION_MAX_LENGTH,
  getQuestionLengthInfo,
  parseAskScopeFromSearchParams,
} from '../../components/ask/askHelpers.ts';

function AnswerSkeleton() {
  return (
    <div aria-label="Searching meetings" className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-3 animate-pulse">
        <div className="h-4 w-2/3 rounded bg-slate-200" />
        <div className="h-3 w-36 rounded bg-slate-100" />
        <div className="space-y-2 pt-3 border-t border-slate-100">
          <div className="h-3.5 w-full rounded bg-slate-200" />
          <div className="h-3.5 w-11/12 rounded bg-slate-200" />
          <div className="h-3.5 w-3/4 rounded bg-slate-200" />
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 animate-pulse">
        <div className="h-3.5 w-48 rounded bg-slate-200" />
        <div className="h-14 w-full rounded-lg bg-slate-100" />
      </div>
    </div>
  );
}

export default function AskPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const scope = parseAskScopeFromSearchParams(searchParams);

  const questionInputId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [question, setQuestion] = useState('');
  const [askedQuestion, setAskedQuestion] = useState('');
  const [askedScopeTitle, setAskedScopeTitle] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSlowRequest, setIsSlowRequest] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<AskResponse | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const lengthInfo = getQuestionLengthInfo(question);

  const submitQuestion = async (rawQuestion: string, overrideMeetingId?: string | null) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || trimmed.length > ASK_QUESTION_MAX_LENGTH) {
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const targetMeetingId =
      overrideMeetingId !== undefined ? overrideMeetingId : scope.meetingId;

    setIsSubmitting(true);
    setIsSlowRequest(false);
    setErrorMessage(null);
    setAskedQuestion(trimmed);
    setAskedScopeTitle(targetMeetingId ? scope.meetingTitle : null);

    const slowTimer = setTimeout(() => setIsSlowRequest(true), 3000);

    try {
      const response = await askApi.askQuestion(
        {
          question: trimmed,
          ...(targetMeetingId ? { meetingId: targetMeetingId } : {}),
        },
        controller.signal,
      );
      setResult(response);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setResult(null);
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to reach Ask Meetings right now. Please try again.',
      );
    } finally {
      clearTimeout(slowTimer);
      setIsSubmitting(false);
      setIsSlowRequest(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !lengthInfo.canSubmit) return;
    void submitQuestion(question);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !eventIsShift(e)) {
      e.preventDefault();
      // Block premature submission while composing text in IME (e.g. CJK / Safari keyCode 229)
      if (e.nativeEvent.isComposing || e.keyCode === 229) {
        return;
      }
      if (!isSubmitting && lengthInfo.canSubmit) {
        formRef.current?.requestSubmit();
      }
    }
  };

  const handleClearScope = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('meetingId');
    next.delete('title');
    setSearchParams(next, { replace: true });
  };

  const handleWidenSearchToAllMeetings = () => {
    handleClearScope();
    if (askedQuestion) {
      void submitQuestion(askedQuestion, null);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Header + Sub-navigation */}
      <div className="space-y-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Ask Meetings</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Ask across your team&rsquo;s completed meetings and inspect cited transcript passages.
          </p>
        </div>
        <AskSubNav />
      </div>

      {/* Optional Meeting Scope Chip */}
      {scope.meetingId && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200/80 bg-indigo-50/70 px-3.5 py-2 text-xs text-indigo-950">
          <div className="flex min-w-0 items-center gap-2">
            <FileText className="h-3.5 w-3.5 shrink-0 text-indigo-600" aria-hidden="true" />
            <span className="truncate">
              Asking within{' '}
              <span className="font-semibold">
                {scope.meetingTitle || 'selected meeting'}
              </span>
            </span>
          </div>

          <button
            type="button"
            onClick={handleClearScope}
            className="mp-btn-press inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <X className="h-3 w-3" aria-hidden="true" />
            <span>Search all meetings</span>
          </button>
        </div>
      )}

      {/* Question Form */}
      <form ref={formRef} onSubmit={handleSubmit}>
        <div className="rounded-xl border border-slate-300 bg-white transition-colors focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500">
          <label htmlFor={questionInputId} className="sr-only">
            Ask a question about your meetings
          </label>
          <textarea
            id={questionInputId}
            rows={3}
            maxLength={ASK_QUESTION_MAX_LENGTH}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isSubmitting}
            placeholder={
              scope.meetingId
                ? `Ask about ${scope.meetingTitle || 'this meeting'}...`
                : 'Ask about decisions, deadlines, owners, or blockers from completed meetings...'
            }
            className="block w-full resize-none border-0 bg-transparent px-4 pt-3.5 pb-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none disabled:opacity-60"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-xl border-t border-slate-100 bg-slate-50/60 px-3.5 py-2.5">
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span className="hidden sm:inline">Press Enter to ask · Shift+Enter for new line</span>
              <span
                className={`tabular-nums font-medium ${
                  lengthInfo.isOverLimit
                    ? 'text-rose-600'
                    : lengthInfo.isNearLimit
                      ? 'text-amber-700'
                      : 'text-slate-400'
                }`}
              >
                {lengthInfo.trimmedLength}/{lengthInfo.maxLength}
              </span>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !lengthInfo.canSubmit}
              className="mp-btn-press inline-flex min-h-[36px] sm:min-h-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Searching...</span>
                </>
              ) : (
                <>
                  <span>Ask</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Slow Server Banner */}
      {isSlowRequest && isSubmitting && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
          <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Waking the server and searching completed transcripts…</span>
        </div>
      )}

      {/* Results / Loading / Error / Guidance */}
      {isSubmitting ? (
        <AnswerSkeleton />
      ) : errorMessage ? (
        <div role="alert" className="rounded-xl border border-rose-200 bg-white p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
            <div className="space-y-2.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Could not answer question</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{errorMessage}</p>
              </div>
              <button
                type="button"
                onClick={() => void submitQuestion(askedQuestion || question)}
                className="mp-btn-press inline-flex min-h-[36px] sm:min-h-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Try again</span>
              </button>
            </div>
          </div>
        </div>
      ) : result ? (
        <div key={result.historyId} className="mp-panel-enter space-y-5">
          <article className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="max-w-[65ch] text-base font-semibold leading-snug text-slate-900">
                  {askedQuestion}
                </h2>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                  <span
                    className={`inline-flex items-center gap-1.5 font-medium ${
                      result.answerable ? 'text-emerald-700' : 'text-slate-600'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        result.answerable ? 'bg-emerald-500' : 'bg-slate-400'
                      }`}
                    />
                    {result.answerable ? 'Grounded answer' : 'No evidence found'}
                  </span>
                  {askedScopeTitle && (
                    <span className="truncate">Scoped to {askedScopeTitle}</span>
                  )}
                </div>
              </div>

              <Link
                to={`/ask/history/${result.historyId}`}
                className="mp-btn-press inline-flex min-h-[36px] sm:min-h-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 shrink-0"
              >
                <History className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>Saved to history</span>
              </Link>
            </div>

            <div className="pt-4">
              {result.answerable ? (
                <p className="max-w-[65ch] whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                  {result.answer}
                </p>
              ) : (
                <div className="rounded-lg bg-slate-50 p-4 space-y-2.5">
                  <div className="flex items-start gap-3">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-slate-900">{result.answer}</p>
                      <p className="max-w-[65ch] text-xs leading-relaxed text-slate-600">
                        Only completed meetings in your team are searched, and MeetPilot abstains
                        rather than guessing when transcripts lack direct evidence.
                      </p>
                    </div>
                  </div>
                  {scope.meetingId && (
                    <div className="sm:pl-7">
                      <button
                        type="button"
                        onClick={handleWidenSearchToAllMeetings}
                        className="mp-btn-press inline-flex min-h-[36px] sm:min-h-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        <span>Search all completed meetings</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </article>

          {result.answerable && result.citations.length > 0 && (
            <AskCitationList citations={result.citations} />
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-indigo-100 bg-indigo-50 text-indigo-600">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xs font-semibold text-slate-900">How grounded answers work</h2>
              <p className="max-w-[65ch] text-xs leading-relaxed text-slate-600">
                Questions are matched against indexed passages from your team&rsquo;s completed
                meetings. Every answer links back to the cited transcripts, and your questions are
                saved privately in your{' '}
                <Link
                  to="/ask/history"
                  className="font-medium text-indigo-600 hover:text-indigo-700 underline underline-offset-2"
                >
                  Ask history
                </Link>
                .
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function eventIsShift(e: KeyboardEvent<HTMLTextAreaElement>): boolean {
  return e.shiftKey;
}
