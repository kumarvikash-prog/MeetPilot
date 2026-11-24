import { AlertCircle, RefreshCw } from 'lucide-react';

interface TaskErrorStateProps {
  message: string;
  onRetry: () => void;
}

export function TaskErrorState({ message, onRetry }: TaskErrorStateProps) {
  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-8 text-center shadow-xs">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-rose-100 text-rose-600">
        <AlertCircle className="w-5 h-5" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-slate-900">Unable to load tasks</h3>
      <p className="mt-1 text-xs text-slate-600 max-w-sm mx-auto">{message}</p>
      <div className="mt-4">
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 shadow-xs hover:bg-rose-50 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Try again</span>
        </button>
      </div>
    </div>
  );
}
