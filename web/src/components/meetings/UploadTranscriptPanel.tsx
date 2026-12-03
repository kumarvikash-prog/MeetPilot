import {
  useState,
  useRef,
  useId,
  type DragEvent,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { FileText, X, AlertCircle, Loader2, Lock, Check } from 'lucide-react';
import { meetingsApi, validateTranscriptFile } from '../../api/meetings.ts';
import { ApiClientError } from '../../api/client.ts';
import type { MeetingUploadResponse } from '../../types/meeting.ts';

interface UploadTranscriptPanelProps {
  onClose: () => void;
  onSuccess: (result: MeetingUploadResponse) => void;
}

interface Participant {
  id: string;
  name: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fileExtLabel(name: string): string {
  const ext = name.split('.').pop()?.toUpperCase() ?? 'TXT';
  return ext;
}

function deriveTitleFromFileName(name: string): string {
  return name
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .trim();
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

const AVATAR_COLORS = [
  'bg-indigo-100 text-indigo-700',
  'bg-violet-100 text-violet-700',
  'bg-rose-100 text-rose-700',
  'bg-amber-100 text-amber-700',
  'bg-teal-100 text-teal-700',
  'bg-sky-100 text-sky-700',
];

function avatarColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
}

function UploadStepper() {
  const steps = ['Upload transcript', 'Review insights', 'Create tasks'];
  return (
    <div className="flex items-center" aria-label="Upload steps">
      {steps.map((label, i) => {
        const active = i === 0;
        return (
          <div key={label} className="flex items-center">
            <div className="flex items-center gap-2">
              <div
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold shrink-0 ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'border-2 border-slate-300 text-slate-400 bg-white'
                }`}
                aria-current={active ? 'step' : undefined}
              >
                {active ? <Check aria-hidden="true" className="w-3.5 h-3.5" /> : i + 1}
              </div>
              <span
                className={`text-sm font-medium whitespace-nowrap ${
                  active ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                {label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div className="mx-3 h-px w-8 sm:w-14 bg-slate-200 shrink-0" aria-hidden="true" />
            )}
          </div>
        );
      })}
    </div>
  );
}

export function UploadTranscriptPanel({ onClose, onSuccess }: UploadTranscriptPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const participantInputRef = useRef<HTMLInputElement>(null);

  const titleId = useId();
  const dateId = useId();
  const contextId = useId();
  const participantInputId = useId();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [isTitleAutoDerived, setIsTitleAutoDerived] = useState(true);
  const [meetingDate, setMeetingDate] = useState('');
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [participantInput, setParticipantInput] = useState('');
  const [context, setContext] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleFileSelection = (file: File | undefined) => {
    if (!file) return;
    const validationError = validateTranscriptFile(file);
    if (validationError) {
      setSelectedFile(null);
      setErrorMessage(validationError);
      return;
    }
    setErrorMessage(null);
    setSelectedFile(file);
    if (isTitleAutoDerived || !title.trim()) {
      setTitle(deriveTitleFromFileName(file.name));
      setIsTitleAutoDerived(true);
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFileSelection(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isUploading) return;
    handleFileSelection(e.dataTransfer.files?.[0]);
  };

  const addParticipant = () => {
    const name = participantInput.trim();
    if (!name) return;
    setParticipants((prev) => [...prev, { id: crypto.randomUUID(), name }]);
    setParticipantInput('');
    participantInputRef.current?.focus();
  };

  const removeParticipant = (id: string) => {
    setParticipants((prev) => prev.filter((p) => p.id !== id));
  };

  const handleParticipantKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addParticipant();
    }
  };

  const handleCancelUpload = () => {
    abortControllerRef.current?.abort();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFile || isUploading) return;

    const validationError = validateTranscriptFile(selectedFile);
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsUploading(true);
    setUploadProgress(0);
    setErrorMessage(null);

    try {
      const result = await meetingsApi.uploadMeeting(selectedFile, title, {
        onProgress: (percent) => setUploadProgress(percent),
        signal: controller.signal,
      });
      setUploadProgress(100);
      onSuccess(result);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        setErrorMessage('Upload cancelled.');
        setUploadProgress(0);
      } else if (err instanceof ApiClientError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Failed to upload transcript. Please try again.');
      }
    } finally {
      setIsUploading(false);
      abortControllerRef.current = null;
    }
  };

  return (
    <section
      aria-label="Upload meeting transcript"
      className="mp-panel-enter rounded-xl border border-slate-200 bg-white"
    >
      {/* Header: title + stepper */}
      <div className="px-6 pt-6 pb-5 border-b border-slate-100">
        <h2 className="text-xl font-semibold text-slate-900">Upload a meeting</h2>
        <p className="mt-1 text-sm text-slate-500">
          Turn your transcript into clear decisions and actionable tasks.
        </p>
        <div className="mt-5 overflow-x-auto pb-1">
          <UploadStepper />
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="px-6 py-5 space-y-5">
          {/* Error banner */}
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
            >
              <AlertCircle aria-hidden="true" className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="font-medium">{errorMessage}</span>
            </div>
          )}

          {/* File row or drop zone */}
          {selectedFile ? (
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <FileText aria-hidden="true" className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900">{selectedFile.name}</p>
                <p className="text-xs text-slate-500 tabular-nums">
                  {formatBytes(selectedFile.size)} · {fileExtLabel(selectedFile.name)} · Ready to
                  analyze
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0"
                />
                Uploaded
              </span>
              {!isUploading && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    setTitle('');
                    setIsTitleAutoDerived(true);
                  }}
                  aria-label="Remove selected file"
                  className="ml-1 shrink-0 rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600 active:scale-[0.95] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <X aria-hidden="true" className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!isUploading) setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-8 text-center transition-colors duration-150 ease-[var(--ease-out)] ${
                isDragging
                  ? 'border-indigo-400 bg-indigo-50/60'
                  : 'border-slate-200 bg-slate-50/40 hover:border-slate-300'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.pdf,text/plain,application/pdf"
                onChange={handleInputChange}
                disabled={isUploading}
                tabIndex={-1}
                className="sr-only"
                aria-label="Choose a transcript file"
              />
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-50 text-indigo-500">
                <FileText aria-hidden="true" className="w-5 h-5" />
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-sm font-semibold text-indigo-600 hover:text-indigo-700 underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded"
                >
                  Choose a file
                </button>
                <span className="text-sm text-slate-500"> or drag and drop it here</span>
                <p className="mt-1 text-xs text-slate-400">TXT or PDF · up to 5 MB</p>
              </div>
            </div>
          )}

          {/* Two-column: title + date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={titleId}
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Meeting title
              </label>
              <input
                id={titleId}
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setIsTitleAutoDerived(false);
                }}
                disabled={isUploading}
                maxLength={255}
                placeholder="e.g. Q4 Engineering Sync"
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>
            <div>
              <label
                htmlFor={dateId}
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Meeting date{' '}
                <span className="text-slate-400 font-normal text-xs">(optional)</span>
              </label>
              <input
                id={dateId}
                type="date"
                value={meetingDate}
                onChange={(e) => setMeetingDate(e.target.value)}
                disabled={isUploading}
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>
          </div>

          {/* Participants tag input */}
          <div>
            <label
              htmlFor={participantInputId}
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Participants
            </label>
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-2 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-shadow">
              {participants.map((p) => (
                <span
                  key={p.id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 pl-1 pr-2 py-0.5"
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${avatarColor(p.name)}`}
                  >
                    {getInitials(p.name)}
                  </span>
                  <span className="text-xs font-medium text-slate-700">{p.name}</span>
                  <button
                    type="button"
                    onClick={() => removeParticipant(p.id)}
                    aria-label={`Remove ${p.name}`}
                    className="rounded-full text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-500"
                  >
                    <X aria-hidden="true" className="w-3 h-3" />
                  </button>
                </span>
              ))}
              <input
                ref={participantInputRef}
                id={participantInputId}
                type="text"
                value={participantInput}
                onChange={(e) => setParticipantInput(e.target.value)}
                onKeyDown={handleParticipantKeyDown}
                disabled={isUploading}
                placeholder={participants.length === 0 ? 'Add a name and press Add' : ''}
                className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:text-slate-500 py-0.5"
              />
              <button
                type="button"
                onClick={addParticipant}
                disabled={!participantInput.trim() || isUploading}
                className="shrink-0 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                Add
              </button>
            </div>
          </div>

          {/* Meeting context textarea */}
          <div>
            <label
              htmlFor={contextId}
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Meeting context{' '}
              <span className="text-slate-400 font-normal text-xs">(optional)</span>
            </label>
            <textarea
              id={contextId}
              value={context}
              onChange={(e) => setContext(e.target.value)}
              disabled={isUploading}
              rows={3}
              placeholder="Add any background info to help the AI give better summaries and action items…"
              className="block w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>

          {/* Privacy notice */}
          <p className="flex items-start gap-2 text-xs text-slate-500">
            <Lock aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
            Transcript text is sent to the Google Gemini API for analysis (subject to your Gemini
            API tier&apos;s data-handling terms). The original file is stored privately for your
            workspace.
          </p>

          {/* Upload progress */}
          {isUploading && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">Uploading…</span>
                <span className="font-semibold text-indigo-700 tabular-nums">
                  {uploadProgress}%
                </span>
              </div>
              <progress
                className="mp-progress"
                value={uploadProgress}
                max={100}
                aria-label="Upload progress"
                aria-valuetext={`${uploadProgress}%`}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4">
          {isUploading ? (
            <button
              type="button"
              onClick={handleCancelUpload}
              className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              Cancel upload
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={!selectedFile || isUploading}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
          >
            {isUploading ? (
              <>
                <Loader2
                  aria-hidden="true"
                  className="w-4 h-4 animate-spin motion-reduce:animate-none"
                />
                Uploading…
              </>
            ) : (
              'Analyze meeting'
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
