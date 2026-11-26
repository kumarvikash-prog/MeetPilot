import { useState, useEffect, useRef } from 'react';
import { Copy, Check, FileText, Loader2, AlertCircle, RotateCw } from 'lucide-react';
import type { JobStage, MeetingTranscript, ProcessingStatus } from '../../types/meeting.ts';

interface TranscriptViewerProps {
  status: ProcessingStatus;
  stage?: JobStage;
  transcript: MeetingTranscript | null;
  isLoading: boolean;
  error: string | null;
  onRetryLoad?: () => void;
}

export function TranscriptViewer({
  status,
  stage,
  transcript,
  isLoading,
  error,
  onRetryLoad,
}: TranscriptViewerProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    if (!transcript?.content) return;
    try {
      await navigator.clipboard.writeText(transcript.content);
      setCopied(true);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard write unavailable
    }
  };

  if (isLoading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <div className="h-4 w-36 bg-slate-200 rounded animate-pulse motion-reduce:animate-none" />
        <div className="space-y-2 pt-2">
          <div className="h-3.5 w-full bg-slate-100 rounded animate-pulse motion-reduce:animate-none" />
          <div className="h-3.5 w-11/12 bg-slate-100 rounded animate-pulse motion-reduce:animate-none" />
          <div className="h-3.5 w-4/5 bg-slate-100 rounded animate-pulse motion-reduce:animate-none" />
          <div className="h-3.5 w-5/6 bg-slate-100 rounded animate-pulse motion-reduce:animate-none" />
        </div>
      </div>
    );
  }

  const isStillExtracting =
    (status === 'queued' || status === 'processing') && (!stage || stage === 'extracting');

  if (isStillExtracting && !transcript) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-2">
        <Loader2
          aria-hidden="true"
          className="w-5 h-5 animate-spin motion-reduce:animate-none text-amber-600 mx-auto"
        />
        <p className="text-sm font-medium text-slate-900">Extracting transcript…</p>
        <p className="text-xs text-slate-500">
          Your transcript text will appear here as soon as extraction finishes.
        </p>
      </div>
    );
  }

  if (error || !transcript) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-3">
        <AlertCircle aria-hidden="true" className="w-5 h-5 text-slate-500 mx-auto" />
        <div className="space-y-1">
          <p className="text-sm font-medium text-slate-900">Transcript not available</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {error || 'No extracted transcript text was found for this meeting.'}
          </p>
        </div>
        {error && onRetryLoad && (
          <button
            type="button"
            onClick={onRetryLoad}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <RotateCw aria-hidden="true" className="w-3.5 h-3.5" />
            <span>Retry loading transcript</span>
          </button>
        )}
      </div>
    );
  }

  const lineCount = transcript.content ? transcript.content.split('\n').length : 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-2.5 border-b border-slate-200/80 bg-slate-50/75">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <FileText aria-hidden="true" className="w-3.5 h-3.5 text-slate-500" />
          <span className="font-medium text-slate-800">Extracted Transcript</span>
          <span aria-hidden="true" className="text-slate-300">
            •
          </span>
          <span className="tabular-nums text-slate-500">{lineCount} lines</span>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          {copied ? (
            <>
              <Check aria-hidden="true" className="w-3.5 h-3.5 text-emerald-600" />
              <span className="text-emerald-700">Copied</span>
            </>
          ) : (
            <>
              <Copy aria-hidden="true" className="w-3.5 h-3.5 text-slate-500" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      <div className="p-4 sm:p-6">
        <div className="max-w-[75ch] text-sm leading-relaxed text-slate-800 whitespace-pre-wrap break-words">
          {transcript.content}
        </div>
      </div>
    </div>
  );
}
