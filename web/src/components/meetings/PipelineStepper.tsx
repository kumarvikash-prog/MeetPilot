import { Check, Loader2, AlertCircle, RotateCw, Clock } from 'lucide-react';
import type { JobStage, ProcessingStatus } from '../../types/meeting.ts';

interface PipelineStepperProps {
  status: ProcessingStatus;
  stage: JobStage;
  error: string | null;
  hasAnalysis: boolean;
  isSlowRequest?: boolean;
  isRetrying?: boolean;
  retryError?: string | null;
  onRetry?: () => void;
}

const STEPS = [
  { key: 'uploaded', label: 'Uploaded' },
  { key: 'extracting', label: 'Extracting' },
  { key: 'analyzing', label: 'Analysing' },
  { key: 'indexing', label: 'Indexing' },
  { key: 'completed', label: 'Completed' },
] as const;

type StepState = 'done' | 'active' | 'queued' | 'failed' | 'pending';

function getStepStates(status: ProcessingStatus, stage: JobStage): StepState[] {
  if (status === 'completed') {
    return ['done', 'done', 'done', 'done', 'done'];
  }

  if (status === 'queued') {
    return ['done', 'queued', 'pending', 'pending', 'pending'];
  }

  const stageIndex = stage === 'analyzing' ? 2 : stage === 'indexing' ? 3 : 1;

  return STEPS.map((_, idx) => {
    if (idx < stageIndex) return 'done';
    if (idx === stageIndex) return status === 'failed' ? 'failed' : 'active';
    return 'pending';
  });
}

function getFailureBanner(stage: JobStage, error: string | null) {
  if (stage === 'analyzing') {
    return {
      title: 'Analysis failed. No summary or action items yet.',
      detail: error,
      buttonLabel: 'Retry',
    };
  }
  if (stage === 'indexing') {
    return {
      title: "Analysis is ready, but this meeting isn't searchable yet.",
      detail: error,
      buttonLabel: 'Retry indexing',
    };
  }
  return {
    title: "Couldn't read this file",
    detail: error || 'Extraction failed unexpectedly. Try again or upload a different .txt file.',
    buttonLabel: 'Retry',
  };
}

const stepStateDescriptions: Record<StepState, string> = {
  done: 'completed',
  active: 'in progress',
  queued: 'queued',
  failed: 'failed',
  pending: 'pending',
};

export function PipelineStepper({
  status,
  stage,
  error,
  hasAnalysis,
  isSlowRequest = false,
  isRetrying = false,
  retryError = null,
  onRetry,
}: PipelineStepperProps) {
  const states = getStepStates(status, stage);
  const failure = status === 'failed' ? getFailureBanner(stage, error) : null;
  const analysisReadyIndexing =
    hasAnalysis && (status === 'processing' || status === 'queued') && stage === 'indexing';

  return (
    <section
      aria-label="Meeting processing pipeline"
      className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4"
    >
      <ol className="grid grid-cols-1 sm:grid-cols-5 gap-3 sm:gap-2">
        {STEPS.map((step, idx) => {
          const state = states[idx];
          const isLast = idx === STEPS.length - 1;
          const isCurrent = state === 'active' || state === 'queued';

          return (
            <li
              key={step.key}
              aria-current={isCurrent ? 'step' : undefined}
              className="relative flex sm:flex-col items-center sm:items-start gap-3 sm:gap-2"
            >
              <div className="flex items-center w-auto sm:w-full">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors duration-150 ease-[var(--ease-out)] ${
                    state === 'done'
                      ? 'bg-emerald-100 text-emerald-700 border border-emerald-300'
                      : state === 'active' || state === 'queued'
                        ? 'bg-amber-100 text-amber-800 border border-amber-300'
                        : state === 'failed'
                          ? 'bg-rose-100 text-rose-700 border border-rose-300'
                          : 'bg-slate-100 text-slate-500 border border-slate-200'
                  }`}
                >
                  {state === 'done' && (
                    <Check aria-hidden="true" className="w-3.5 h-3.5 stroke-[2.5]" />
                  )}
                  {state === 'active' && (
                    <Loader2
                      aria-hidden="true"
                      className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none"
                    />
                  )}
                  {state === 'queued' && <Clock aria-hidden="true" className="w-3.5 h-3.5" />}
                  {state === 'failed' && <AlertCircle aria-hidden="true" className="w-3.5 h-3.5" />}
                  {state === 'pending' && (
                    <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                  )}
                </div>

                {!isLast && (
                  <div
                    aria-hidden="true"
                    className={`hidden sm:block h-0.5 flex-1 mx-2 rounded-full ${
                      state === 'done' ? 'bg-emerald-300' : 'bg-slate-200'
                    }`}
                  />
                )}
              </div>

              <div className="flex items-center justify-between flex-1 sm:flex-initial w-full">
                <span
                  className={`text-xs font-medium ${
                    state === 'done'
                      ? 'text-slate-900'
                      : state === 'active' || state === 'queued'
                        ? 'text-amber-900 font-semibold'
                        : state === 'failed'
                          ? 'text-rose-800 font-semibold'
                          : 'text-slate-500'
                  }`}
                >
                  {step.label}
                  <span className="sr-only"> ({stepStateDescriptions[state]})</span>
                </span>
                {isCurrent && (
                  <span className="sm:hidden text-[11px] font-medium text-amber-800">
                    {state === 'queued' ? 'Queued' : 'In progress'}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {isSlowRequest && (status === 'queued' || status === 'processing') && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
        >
          <Clock aria-hidden="true" className="w-3.5 h-3.5 text-amber-700 shrink-0" />
          <span>Waking the server… Status will refresh automatically.</span>
        </div>
      )}

      {analysisReadyIndexing && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900"
        >
          <Loader2
            aria-hidden="true"
            className="w-3.5 h-3.5 text-amber-700 animate-spin motion-reduce:animate-none shrink-0"
          />
          <span>Analysis ready — search indexing in progress</span>
        </div>
      )}

      {failure && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle aria-hidden="true" className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-rose-900">{failure.title}</p>
              {failure.detail && <p className="mt-0.5 text-rose-700">{failure.detail}</p>}
              {retryError && <p className="mt-1 font-medium text-rose-800">{retryError}</p>}
            </div>
          </div>

          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              disabled={isRetrying}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 active:scale-[0.98] disabled:opacity-60 transition-[background-color,transform] duration-150 ease-[var(--ease-out)] shrink-0 self-start sm:self-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
            >
              {isRetrying ? (
                <Loader2
                  aria-hidden="true"
                  className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none"
                />
              ) : (
                <RotateCw aria-hidden="true" className="w-3.5 h-3.5" />
              )}
              <span>{isRetrying ? 'Retrying…' : failure.buttonLabel}</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
