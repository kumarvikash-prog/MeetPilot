import {
  useState,
  useEffect,
  useCallback,
  useRef,
  useId,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { Link, useParams, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Pencil,
  Check,
  X,
  AlertCircle,
  RotateCw,
  Calendar,
  MessageSquareText,
} from 'lucide-react';
import { meetingsApi } from '../../api/meetings.ts';
import { tasksApi } from '../../api/tasks.ts';
import { ApiClientError } from '../../api/client.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import type { Meeting, MeetingActionItem, MeetingTranscript } from '../../types/meeting.ts';
import type { TaskStatus } from '../../types/task.ts';
import type { TeamMember } from '../../types/workspace.ts';
import { MeetingStatusBadge } from '../../components/meetings/MeetingStatusBadge.tsx';
import { PipelineStepper } from '../../components/meetings/PipelineStepper.tsx';
import { TranscriptViewer } from '../../components/meetings/TranscriptViewer.tsx';
import {
  ActionItemsPanel,
  AnalysisUnavailablePanel,
  DecisionsPanel,
  SummaryPanel,
} from '../../components/meetings/AnalysisPanels.tsx';
import {
  getDefaultMeetingTab,
  type MeetingTabKey,
} from '../../components/meetings/analysisHelpers.ts';
import { buildAskAboutMeetingUrl } from '../../components/ask/askHelpers.ts';
import {
  formatLongDate,
  formatShortDate,
  formatRelativeTime,
  getInitials,
} from '../../utils/date.ts';

type DetailTabKey = MeetingTabKey;

const TABS: ReadonlyArray<{
  key: DetailTabKey;
  label: string;
}> = [
  { key: 'summary', label: 'Summary' },
  { key: 'action_items', label: 'Action items' },
  { key: 'decisions', label: 'Decisions' },
  { key: 'transcript', label: 'Transcript' },
];

export default function MeetingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, role, team } = useAuth();
  const location = useLocation();
  const justUploaded = Boolean(
    (location.state as { justUploaded?: boolean } | null)?.justUploaded,
  );
  const renameErrorId = useId();

  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [transcript, setTranscript] = useState<MeetingTranscript | null>(null);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isSlowRequest, setIsSlowRequest] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isLoadingTranscript, setIsLoadingTranscript] = useState(false);
  const [transcriptError, setTranscriptError] = useState<string | null>(null);

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [isSavingTitle, setIsSavingTitle] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);

  const [isRetrying, setIsRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);

  // Summary is first in the tab bar; in Step 4 (before AI analysis exists), default to Transcript
  // once meeting loads without analysis unless user explicitly selects another tab.
  const [activeTab, setActiveTab] = useState<DetailTabKey>('summary');
  const userPickedTabRef = useRef(false);

  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const renameBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setMeeting(null);
    setTranscript(null);
    setTranscriptError(null);
    setIsEditingTitle(false);
    setRenameError(null);
    setRetryError(null);
    setActiveTab('summary');
    userPickedTabRef.current = false;
  }, [id]);

  const loadTranscript = useCallback(async (meetingId: string) => {
    setIsLoadingTranscript(true);
    setTranscriptError(null);
    try {
      const res = await meetingsApi.getTranscript(meetingId);
      setTranscript(res.transcript);
    } catch (err: unknown) {
      setTranscriptError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to load transcript text.',
      );
    } finally {
      setIsLoadingTranscript(false);
    }
  }, []);

  const loadMeeting = useCallback(
    async (silent = false) => {
      if (!id) return;
      if (silent && inFlightRef.current) return;

      if (!silent) {
        abortRef.current?.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      inFlightRef.current = true;

      if (!silent) {
        setIsLoading(true);
        setErrorMessage(null);
      }

      const slowTimer = !silent ? setTimeout(() => setIsSlowRequest(true), 3000) : null;

      try {
        const res = await meetingsApi.getMeeting(id, controller.signal);
        setMeeting(res.meeting);
        setErrorMessage(null);

        if (!userPickedTabRef.current) {
          setActiveTab(getDefaultMeetingTab(res.meeting.hasAnalysis));
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
        if (!silent) {
          setErrorMessage(
            err instanceof ApiClientError
              ? err.message
              : 'Unable to load meeting details.',
          );
        }
      } finally {
        if (slowTimer) clearTimeout(slowTimer);
        if (!controller.signal.aborted && abortRef.current === controller) {
          inFlightRef.current = false;
          if (!silent) {
            setIsSlowRequest(false);
            setIsLoading(false);
          }
        }
      }
    },
    [id],
  );

  useEffect(() => {
    void loadMeeting(false);
    return () => {
      abortRef.current?.abort();
    };
  }, [loadMeeting]);

  useEffect(() => {
    let active = true;
    if (!team?.id) return;
    tasksApi
      .getTeamMembers()
      .then((members) => {
        if (active) setTeamMembers(members);
      })
      .catch(() => {
        // Fallback: card still renders without member list
      });
    return () => {
      active = false;
    };
  }, [team?.id]);

  useEffect(() => {
    if (!meeting) return;
    if (meeting.status !== 'queued' && meeting.status !== 'processing') return;

    const timer = setInterval(() => {
      void loadMeeting(true);
    }, 2000);
    return () => clearInterval(timer);
  }, [meeting, loadMeeting]);

  const transcriptReady =
    Boolean(meeting) &&
    (meeting!.status === 'completed' ||
      meeting!.stage === 'analyzing' ||
      meeting!.stage === 'indexing' ||
      meeting!.hasAnalysis);

  useEffect(() => {
    if (!meeting || !id) return;
    if (transcriptReady && !transcript && !isLoadingTranscript && !transcriptError) {
      void loadTranscript(id);
    }
  }, [meeting, id, transcriptReady, transcript, isLoadingTranscript, transcriptError, loadTranscript]);

  const handleStartEditTitle = () => {
    if (!meeting) return;
    setDraftTitle(meeting.title);
    setRenameError(null);
    setIsEditingTitle(true);
  };

  const handleCancelEditTitle = () => {
    setIsEditingTitle(false);
    setRenameError(null);
    requestAnimationFrame(() => renameBtnRef.current?.focus());
  };

  const handleSaveTitle = async (e: FormEvent) => {
    e.preventDefault();
    if (!meeting || !id || isSavingTitle) return;

    const trimmed = draftTitle.trim();
    if (!trimmed) {
      setRenameError('Title cannot be empty.');
      return;
    }

    setIsSavingTitle(true);
    setRenameError(null);

    try {
      const res = await meetingsApi.renameMeeting(id, trimmed);
      setMeeting(res.meeting);
      setIsEditingTitle(false);
      requestAnimationFrame(() => renameBtnRef.current?.focus());
    } catch (err: unknown) {
      setRenameError(
        err instanceof ApiClientError ? err.message : 'Failed to rename meeting.',
      );
    } finally {
      setIsSavingTitle(false);
    }
  };

  const handleRetry = async () => {
    if (!id || isRetrying) return;
    setIsRetrying(true);
    setRetryError(null);
    setTranscript(null);
    setTranscriptError(null);

    try {
      await meetingsApi.retryMeeting(id);
      await loadMeeting(true);
    } catch (err: unknown) {
      setRetryError(
        err instanceof ApiClientError ? err.message : 'Failed to retry meeting.',
      );
    } finally {
      setIsRetrying(false);
    }
  };

  const handleActionItemUpdated = useCallback((updated: MeetingActionItem) => {
    setMeeting((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        actionItems: (prev.actionItems ?? []).map((item) =>
          item.id === updated.id ? updated : item,
        ),
      };
    });
  }, []);

  const handleActionItemConverted = useCallback(
    (actionItemId: string, taskId: string, taskStatus: TaskStatus) => {
      setMeeting((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          actionItems: (prev.actionItems ?? []).map((item) =>
            item.id === actionItemId
              ? {
                  ...item,
                  convertedTaskId: taskId,
                  convertedTaskStatus: taskStatus,
                }
              : item,
          ),
        };
      });
    },
    [],
  );

  const selectTab = (key: DetailTabKey) => {
    userPickedTabRef.current = true;
    setActiveTab(key);
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = TABS.findIndex((t) => t.key === activeTab);
    if (currentIndex === -1) return;

    let nextIndex = currentIndex;
    if (e.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % TABS.length;
    } else if (e.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + TABS.length) % TABS.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = TABS.length - 1;
    } else {
      return;
    }

    e.preventDefault();
    const nextTab = TABS[nextIndex];
    selectTab(nextTab.key);
    tabRefs.current[nextTab.key]?.focus();
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-4 w-32 bg-slate-200 rounded animate-pulse motion-reduce:animate-none" />
        <div className="space-y-2 border-b border-slate-200 pb-5">
          <div className="h-7 w-72 bg-slate-200 rounded animate-pulse motion-reduce:animate-none" />
          <div className="h-4 w-52 bg-slate-100 rounded animate-pulse motion-reduce:animate-none" />
        </div>
        <div className="h-28 rounded-xl border border-slate-200 bg-white animate-pulse motion-reduce:animate-none" />
        <div className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse motion-reduce:animate-none" />
      </div>
    );
  }

  if (errorMessage || !meeting) {
    return (
      <div className="space-y-4">
        <Link
          to="/meetings"
          className="inline-flex items-center gap-1.5 rounded-md py-1.5 px-2 -ml-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <ArrowLeft aria-hidden="true" className="w-3.5 h-3.5" />
          <span>Back to meetings</span>
        </Link>

        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-white p-8 text-center space-y-3"
        >
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertCircle aria-hidden="true" className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-slate-900">Meeting unavailable</h1>
            <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
              {errorMessage || 'This meeting could not be found.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadMeeting(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <RotateCw aria-hidden="true" className="w-3.5 h-3.5" />
            <span>Try again</span>
          </button>
        </div>
      </div>
    );
  }

  const uploaderName = meeting.uploadedBy?.displayName || 'Team member';
  const uploaderInitials = getInitials(meeting.uploadedBy?.displayName, meeting.uploadedBy?.email);

  return (
    <div className="space-y-6">
      {justUploaded && (
        <div role="status" aria-live="polite" className="sr-only">
          Transcript uploaded and queued for extraction.
        </div>
      )}

      {/* Breadcrumb + Header */}
      <div className="space-y-2.5 border-b border-slate-200/80 pb-5">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500">
          <Link
            to="/meetings"
            className="inline-flex items-center gap-1 rounded-md py-1 px-1.5 -ml-1.5 font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <ArrowLeft aria-hidden="true" className="w-3.5 h-3.5" />
            <span>Meetings</span>
          </Link>
          <span aria-hidden="true" className="text-slate-300">
            /
          </span>
          <span className="truncate font-medium text-slate-800 max-w-[260px] sm:max-w-md">
            {meeting.title}
          </span>
        </nav>

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-2">
            {isEditingTitle ? (
              <form onSubmit={handleSaveTitle} className="space-y-1.5 max-w-lg">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    disabled={isSavingTitle}
                    maxLength={255}
                    aria-label="Meeting title"
                    aria-invalid={Boolean(renameError)}
                    aria-describedby={renameError ? renameErrorId : undefined}
                    autoFocus
                    className="block w-full rounded-lg border border-indigo-400 bg-white px-3 py-1.5 text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                  <button
                    type="submit"
                    disabled={isSavingTitle}
                    aria-label="Save title"
                    className="inline-flex items-center justify-center rounded-lg bg-indigo-600 p-2 text-white hover:bg-indigo-700 active:scale-[0.98] disabled:opacity-50 transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1"
                  >
                    <Check aria-hidden="true" className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelEditTitle}
                    disabled={isSavingTitle}
                    aria-label="Cancel rename"
                    className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    <X aria-hidden="true" className="w-4 h-4" />
                  </button>
                </div>
                {renameError && (
                  <p id={renameErrorId} role="alert" className="text-xs text-rose-700">
                    {renameError}
                  </p>
                )}
              </form>
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 truncate">
                  {meeting.title}
                </h1>
                <button
                  ref={renameBtnRef}
                  type="button"
                  onClick={handleStartEditTitle}
                  aria-label="Rename meeting"
                  title="Rename meeting"
                  className="rounded-md p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <Pencil aria-hidden="true" className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <Calendar aria-hidden="true" className="w-3.5 h-3.5 text-slate-400" />
                <time dateTime={meeting.createdAt}>{formatLongDate(meeting.createdAt)}</time>
              </span>
              <MeetingStatusBadge
                status={meeting.status}
                stage={meeting.stage}
                hasAnalysis={meeting.hasAnalysis}
              />
              <span className="inline-flex items-center gap-1.5">
                <span className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-semibold inline-flex items-center justify-center">
                  {uploaderInitials}
                </span>
                <span className="text-slate-600">{uploaderName}</span>
              </span>
              {meeting.status === 'completed' && (
                <Link
                  to={buildAskAboutMeetingUrl(meeting.id, meeting.title)}
                  className="mp-btn-press inline-flex min-h-[36px] sm:min-h-0 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <MessageSquareText aria-hidden="true" className="w-3.5 h-3.5" />
                  <span>Ask about this meeting</span>
                </Link>
              )}
            </div>
          </div>

          <div className="lg:max-w-[540px] w-full shrink-0">
            <PipelineStepper
              status={meeting.status}
              stage={meeting.stage}
              error={meeting.error}
              hasAnalysis={meeting.hasAnalysis}
              isSlowRequest={isSlowRequest}
              isRetrying={isRetrying}
              retryError={retryError}
              onRetry={handleRetry}
            />
          </div>
        </div>
      </div>

      {/* Two-Column Detail Workspace + Metadata Sidebar (inspired by reference) */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_270px] gap-6 items-start">
        {/* Main Tabbed Content — Summary first */}
        <div className="min-w-0 space-y-4">
          <div
            role="tablist"
            aria-label="Meeting sections"
            onKeyDown={handleTabKeyDown}
            className="flex flex-wrap sm:flex-nowrap items-center gap-0.5 sm:gap-1 border-b border-slate-200"
          >
            {TABS.map((tab) => {
              const isSelected = activeTab === tab.key;

              return (
                <button
                  key={tab.key}
                  ref={(el) => {
                    tabRefs.current[tab.key] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`tab-${tab.key}`}
                  aria-selected={isSelected}
                  aria-controls={`panel-${tab.key}`}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => selectTab(tab.key)}
                  className={`mp-tab flex-none inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 ${
                    isSelected
                      ? 'text-slate-900'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span>{tab.label}</span>
                  {(tab.key === 'action_items' || tab.key === 'decisions') && (
                    <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 tabular-nums">
                      {tab.key === 'action_items'
                        ? (meeting.actionItems?.length ?? 0)
                        : (meeting.decisions?.length ?? 0)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {activeTab === 'transcript' ? (
            <div
              role="tabpanel"
              id="panel-transcript"
              aria-labelledby="tab-transcript"
              tabIndex={0}
              className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
            >
              <TranscriptViewer
                status={meeting.status}
                stage={meeting.stage}
                transcript={transcript}
                isLoading={isLoadingTranscript}
                error={transcriptError}
                onRetryLoad={id ? () => void loadTranscript(id) : undefined}
              />
            </div>
          ) : (
            <div
              role="tabpanel"
              id={`panel-${activeTab}`}
              aria-labelledby={`tab-${activeTab}`}
              tabIndex={0}
              className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
            >
              {!meeting.hasAnalysis || !meeting.analysis ? (
                <AnalysisUnavailablePanel
                  status={meeting.status}
                  stage={meeting.stage}
                  onViewTranscript={() => selectTab('transcript')}
                />
              ) : activeTab === 'summary' ? (
                <SummaryPanel
                  analysis={meeting.analysis}
                  actionItems={meeting.actionItems ?? []}
                  onOpenActionItems={() => selectTab('action_items')}
                />
              ) : activeTab === 'decisions' ? (
                <DecisionsPanel decisions={meeting.decisions ?? []} />
              ) : (
                <ActionItemsPanel
                  actionItems={meeting.actionItems ?? []}
                  teamMembers={teamMembers}
                  currentUserId={user?.id}
                  currentRole={role}
                  onItemUpdated={handleActionItemUpdated}
                  onItemConverted={handleActionItemConverted}
                />
              )}
            </div>
          )}
        </div>

        {/* Right Metadata Sidebar */}
        <aside aria-label="Meeting metadata" className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <h2 className="text-xs font-semibold text-slate-900">Uploaded by</h2>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 text-xs font-semibold flex items-center justify-center shrink-0">
                {uploaderInitials}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-900 truncate">{uploaderName}</p>
                {meeting.uploadedBy?.email && (
                  <p className="text-[11px] text-slate-500 truncate">
                    {meeting.uploadedBy.email}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <h2 className="text-xs font-semibold text-slate-900">Source</h2>
            <dl className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Format</dt>
                <dd className="font-medium text-slate-800">TXT</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Uploaded</dt>
                <dd className="font-medium text-slate-800 tabular-nums">
                  {formatShortDate(meeting.createdAt)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Last updated</dt>
                <dd className="font-medium text-slate-800 tabular-nums">
                  {formatRelativeTime(meeting.updatedAt)}
                </dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}
