import {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
  useId,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  ArrowUp,
  FileText,
  Globe,
  History,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { askApi } from '../../api/ask.ts';
import { meetingsApi } from '../../api/meetings.ts';
import { ApiClientError } from '../../api/client.ts';
import type { AskHistoryEntry, AskHistorySummary } from '../../types/ask.ts';
import type { Meeting } from '../../types/meeting.ts';
import { formatLongDate, formatShortDate } from '../../utils/date.ts';
import { SelectDropdown, type SelectDropdownOption } from '../meetings/SelectDropdown.tsx';
import { AskChatTurn, type AskTurnDisplayData } from './AskChatTurn.tsx';
import { AskHistorySidebar } from './AskHistorySidebar.tsx';
import { DeleteHistoryConfirmDialog } from './DeleteHistoryConfirmDialog.tsx';
import {
  ASK_QUESTION_MAX_LENGTH,
  buildAskAboutMeetingUrl,
  buildAskStarterPrompts,
  getCompletedMeetingsForScope,
  getNextHistoryOffsetAfterDelete,
  getNextSelectedIdAfterDelete,
  getQuestionLengthInfo,
  parseAskScopeFromSearchParams,
} from './askHelpers.ts';

const PAGE_LIMIT = 20;

export function AskWorkspace() {
  const { id: selectedId } = useParams<{ id?: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlScope = parseAskScopeFromSearchParams(searchParams);

  const composerId = useId();
  const scopeLabelId = useId();
  const scopeButtonId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const listAbortRef = useRef<AbortController | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);
  const askAbortRef = useRef<AbortController | null>(null);

  // Sidebar & drawer state
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState(true);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(
    () => location.pathname === '/ask/history' && !selectedId,
  );

  // History list state
  const [entries, setEntries] = useState<AskHistorySummary[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [isListLoading, setIsListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  // History detail state (when /ask/history/:id is active)
  const [selectedEntry, setSelectedEntry] = useState<AskHistoryEntry | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailNotFound, setDetailNotFound] = useState(false);
  const [entryToDelete, setEntryToDelete] = useState<AskHistorySummary | null>(null);

  // Completed meetings for scope picker
  const [completedMeetings, setCompletedMeetings] = useState<Meeting[]>([]);
  const [meetingsLoaded, setMeetingsLoaded] = useState(false);

  // Live session state
  const [question, setQuestion] = useState('');
  const [sessionTurns, setSessionTurns] = useState<AskTurnDisplayData[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const lengthInfo = getQuestionLengthInfo(question);

  // Fetch completed meetings once for in-composer scope dropdown & readiness cue
  useEffect(() => {
    const controller = new AbortController();
    meetingsApi
      .listMeetings({ limit: 50 }, controller.signal)
      .then((res) => {
        setCompletedMeetings(getCompletedMeetingsForScope(res.meetings));
        setMeetingsLoaded(true);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        setMeetingsLoaded(true);
      });

    return () => controller.abort();
  }, []);

  // Open mobile drawer when visiting /ask/history without an entry id
  useEffect(() => {
    if (location.pathname === '/ask/history' && !selectedId && window.innerWidth < 1024) {
      setIsMobileDrawerOpen(true);
    }
  }, [location.pathname, selectedId]);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!isMobileDrawerOpen) return;
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMobileDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileDrawerOpen]);

  // Track elapsed thinking time while a question is in flight
  useEffect(() => {
    if (!isSubmitting) {
      setElapsedSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isSubmitting]);

  // Abort active ask on unmount
  useEffect(() => {
    return () => {
      askAbortRef.current?.abort();
    };
  }, []);

  const loadHistoryList = useCallback(
    async (targetOffset = offset, silent = false) => {
      listAbortRef.current?.abort();
      const controller = new AbortController();
      listAbortRef.current = controller;

      if (!silent) {
        setIsListLoading(true);
        setListError(null);
      }

      try {
        const res = await askApi.listHistory(
          { limit: PAGE_LIMIT, offset: targetOffset },
          controller.signal,
        );
        setEntries(res.entries);
        setTotal(res.total);
        setListError(null);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
        if (!silent) {
          setListError(
            err instanceof ApiClientError
              ? err.message
              : 'Unable to load your Ask history.',
          );
        }
      } finally {
        if (!silent) {
          setIsListLoading(false);
        }
      }
    },
    [offset],
  );

  const loadEntryDetail = useCallback(async (entryId: string) => {
    detailAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;

    setIsDetailLoading(true);
    setDetailError(null);
    setDetailNotFound(false);

    try {
      const res = await askApi.getHistoryEntry(entryId, controller.signal);
      setSelectedEntry(res.entry);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setSelectedEntry(null);
      if (err instanceof ApiClientError && err.status === 404) {
        setDetailNotFound(true);
      } else {
        setDetailError(
          err instanceof ApiClientError
            ? err.message
            : 'Unable to load this saved answer.',
        );
      }
    } finally {
      setIsDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistoryList(offset);
    return () => {
      listAbortRef.current?.abort();
    };
  }, [loadHistoryList, offset]);

  useEffect(() => {
    if (!selectedId) {
      detailAbortRef.current?.abort();
      setSelectedEntry(null);
      setIsDetailLoading(false);
      setDetailError(null);
      setDetailNotFound(false);
      return;
    }

    void loadEntryDetail(selectedId);
    return () => {
      detailAbortRef.current?.abort();
    };
  }, [selectedId, loadEntryDetail]);

  // Smooth scroll chat container when turns change
  useEffect(() => {
    if (selectedId || sessionTurns.length === 0) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    messagesEndRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [sessionTurns, selectedId]);

  const activeMeeting = useMemo(
    () => completedMeetings.find((m) => m.id === urlScope.meetingId) ?? null,
    [completedMeetings, urlScope.meetingId],
  );
  const activeScopeTitle = activeMeeting?.title ?? urlScope.meetingTitle ?? null;

  const scopeOptions = useMemo<ReadonlyArray<SelectDropdownOption<string>>>(() => {
    const allOption: SelectDropdownOption<string> = {
      value: '',
      label: 'All completed meetings',
      description:
        completedMeetings.length > 0
          ? `${completedMeetings.length} indexed ${completedMeetings.length === 1 ? 'meeting' : 'meetings'}`
          : meetingsLoaded
            ? 'No completed meetings yet'
            : 'Loading completed meetings…',
      leading: <Globe className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />,
    };

    const meetingOpts: SelectDropdownOption<string>[] = completedMeetings.map((m) => ({
      value: m.id,
      label: m.title,
      description: formatShortDate(m.completedAt ?? m.createdAt),
      leading: <FileText className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />,
    }));

    if (
      urlScope.meetingId &&
      !completedMeetings.some((m) => m.id === urlScope.meetingId)
    ) {
      meetingOpts.unshift({
        value: urlScope.meetingId,
        label: urlScope.meetingTitle || 'Selected meeting',
        description: 'Scoped meeting',
        leading: <FileText className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />,
      });
    }

    return [allOption, ...meetingOpts];
  }, [completedMeetings, meetingsLoaded, urlScope.meetingId, urlScope.meetingTitle]);

  const handleScopeChange = (nextMeetingId: string) => {
    const next = new URLSearchParams(searchParams);
    if (!nextMeetingId) {
      next.delete('meetingId');
      next.delete('title');
      setSearchParams(next, { replace: true });
      return;
    }

    const picked = completedMeetings.find((m) => m.id === nextMeetingId);
    next.set('meetingId', nextMeetingId);
    if (picked?.title) {
      next.set('title', picked.title);
    } else if (!next.get('title')) {
      next.delete('title');
    }
    setSearchParams(next, { replace: true });
  };

  const submitQuestion = async (
    rawQuestion: string,
    overrideMeetingId?: string | null,
    replaceTurnId?: string,
  ) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || trimmed.length > ASK_QUESTION_MAX_LENGTH || isSubmitting) {
      return;
    }

    askAbortRef.current?.abort();
    const controller = new AbortController();
    askAbortRef.current = controller;

    const targetMeetingId =
      overrideMeetingId !== undefined ? overrideMeetingId : urlScope.meetingId;
    const targetScopeTitle = targetMeetingId
      ? targetMeetingId === urlScope.meetingId
        ? activeScopeTitle
        : completedMeetings.find((m) => m.id === targetMeetingId)?.title ?? null
      : null;

    // If user is currently viewing a saved history entry, jump into live chat smoothly
    if (selectedId || location.pathname !== '/ask') {
      navigate(
        targetMeetingId
          ? buildAskAboutMeetingUrl(targetMeetingId, targetScopeTitle || 'Selected meeting')
          : '/ask',
      );
    }

    const turnId = replaceTurnId ?? `turn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    setQuestion('');
    setIsSubmitting(true);
    setElapsedSeconds(0);

    setSessionTurns((prev) => {
      const pendingTurn: AskTurnDisplayData = {
        id: turnId,
        question: trimmed,
        scopeTitle: targetScopeTitle,
        status: 'loading',
        createdAt: new Date().toISOString(),
      };
      if (replaceTurnId) {
        return prev.map((t) => (t.id === replaceTurnId ? pendingTurn : t));
      }
      return [...prev, pendingTurn];
    });

    try {
      const response = await askApi.askQuestion(
        {
          question: trimmed,
          ...(targetMeetingId ? { meetingId: targetMeetingId } : {}),
        },
        controller.signal,
      );

      setSessionTurns((prev) =>
        prev.map((t) =>
          t.id === turnId
            ? {
                ...t,
                status: 'done',
                answerable: response.answerable,
                answer: response.answer,
                citations: response.citations,
                historyId: response.historyId,
                createdAt: response.createdAt,
                canWidenToAllMeetings: !response.answerable && Boolean(targetMeetingId),
              }
            : t,
        ),
      );

      // Update sidebar immediately on page 1, or reload silently
      if (offset === 0) {
        const summaryItem: AskHistorySummary = {
          id: response.historyId,
          question: trimmed,
          answerable: response.answerable,
          createdAt: response.createdAt,
        };
        setEntries((prev) => [summaryItem, ...prev.filter((e) => e.id !== response.historyId)]);
        setTotal((prev) => prev + 1);
      } else {
        setOffset(0);
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const msg =
        err instanceof ApiClientError
          ? err.message
          : 'Unable to reach Ask Meetings right now. Please try again.';

      setSessionTurns((prev) =>
        prev.map((t) =>
          t.id === turnId
            ? {
                ...t,
                status: 'error',
                errorMessage: msg,
                canWidenToAllMeetings: false,
              }
            : t,
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !lengthInfo.canSubmit) return;
    void submitQuestion(question);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (e.nativeEvent.isComposing || e.keyCode === 229) {
        return;
      }
      if (!isSubmitting && lengthInfo.canSubmit) {
        formRef.current?.requestSubmit();
      }
    }
  };

  const handleNewQuestion = () => {
    askAbortRef.current?.abort();
    setIsSubmitting(false);
    setSessionTurns([]);
    setIsMobileDrawerOpen(false);
    navigate('/ask');
    requestAnimationFrame(() => textareaRef.current?.focus({ preventScroll: true }));
  };

  const handleAskAgain = (savedQuestion: string) => {
    setQuestion(savedQuestion);
    navigate('/ask');
    requestAnimationFrame(() => textareaRef.current?.focus({ preventScroll: true }));
  };

  const handleConfirmDelete = async (entryId: string) => {
    await askApi.deleteHistoryEntry(entryId);

    const nextOffset = getNextHistoryOffsetAfterDelete(offset, entries.length, PAGE_LIMIT);
    const nextSelectedId = getNextSelectedIdAfterDelete(entries, entryId, selectedId ?? null);

    setEntries((prev) => prev.filter((item) => item.id !== entryId));
    setTotal((prev) => Math.max(0, prev - 1));
    setSessionTurns((prev) =>
      prev.map((t) => (t.historyId === entryId ? { ...t, historyId: undefined } : t)),
    );

    if (selectedId === entryId) {
      setSelectedEntry(null);
      if (nextSelectedId && window.innerWidth >= 1024) {
        navigate(`/ask/history/${nextSelectedId}`, { replace: true });
      } else {
        navigate('/ask', { replace: true });
      }
    }

    if (nextOffset !== offset) {
      setOffset(nextOffset);
    } else {
      void loadHistoryList(nextOffset, true);
    }
  };

  const starterPrompts = buildAskStarterPrompts(activeScopeTitle);

  const savedEntryTurn: AskTurnDisplayData | null = selectedEntry
    ? {
        id: selectedEntry.id,
        question: selectedEntry.question,
        status: 'done',
        answerable: selectedEntry.answerable,
        answer: selectedEntry.answer,
        citations: selectedEntry.citations,
        historyId: selectedEntry.id,
        createdAt: selectedEntry.createdAt,
      }
    : null;

  return (
    <>
      <div className="mx-auto max-w-6xl">
        <div className="flex h-[calc(100dvh-6.5rem)] min-h-[460px] lg:h-[calc(100dvh-7.25rem)] lg:max-h-[860px] overflow-hidden rounded-xl border border-slate-200 bg-white">
          {/* Desktop Collapsible History Sidebar */}
          {isDesktopSidebarOpen && (
            <aside
              aria-label="Private Ask history"
              className="hidden lg:block w-72 shrink-0 border-r border-slate-200"
            >
              <AskHistorySidebar
                entries={entries}
                total={total}
                offset={offset}
                pageLimit={PAGE_LIMIT}
                selectedId={selectedId}
                isLoading={isListLoading}
                errorMessage={listError}
                onRetryLoad={() => void loadHistoryList(offset)}
                onPageChange={setOffset}
                onNewQuestion={handleNewQuestion}
                onSelectEntry={() => setIsMobileDrawerOpen(false)}
                onRequestDelete={setEntryToDelete}
              />
            </aside>
          )}

          {/* Mobile History Slide-Over Drawer */}
          {isMobileDrawerOpen && (
            <div className="lg:hidden fixed inset-0 z-50 flex">
              <div
                aria-hidden="true"
                onClick={() => setIsMobileDrawerOpen(false)}
                className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px]"
              />
              <aside
                aria-label="Private Ask history"
                className="relative z-10 h-full w-80 max-w-[85vw] border-r border-slate-200 bg-white shadow-xl"
              >
                <AskHistorySidebar
                  entries={entries}
                  total={total}
                  offset={offset}
                  pageLimit={PAGE_LIMIT}
                  selectedId={selectedId}
                  isLoading={isListLoading}
                  errorMessage={listError}
                  onRetryLoad={() => void loadHistoryList(offset)}
                  onPageChange={setOffset}
                  onNewQuestion={handleNewQuestion}
                  onSelectEntry={() => setIsMobileDrawerOpen(false)}
                  onRequestDelete={setEntryToDelete}
                  onCloseMobileDrawer={() => setIsMobileDrawerOpen(false)}
                />
              </aside>
            </div>
          )}

          {/* Main Chat Workspace */}
          <div className="flex min-w-0 flex-1 flex-col bg-white">
            {/* Compact Top Workspace Header */}
            <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-3.5 py-2.5 sm:px-5">
              <div className="flex min-w-0 items-center gap-2">
                {/* Desktop Sidebar Toggle */}
                <button
                  type="button"
                  onClick={() => setIsDesktopSidebarOpen((prev) => !prev)}
                  aria-label={isDesktopSidebarOpen ? 'Hide history sidebar' : 'Show history sidebar'}
                  title={isDesktopSidebarOpen ? 'Hide history' : 'Show history'}
                  className="hidden lg:inline-flex mp-btn-press h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  {isDesktopSidebarOpen ? (
                    <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>

                {/* Mobile History Drawer Trigger */}
                <button
                  type="button"
                  onClick={() => setIsMobileDrawerOpen(true)}
                  className="lg:hidden mp-btn-press inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <History className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>History</span>
                  {total > 0 && (
                    <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[11px] font-semibold text-slate-600 tabular-nums">
                      {total}
                    </span>
                  )}
                </button>

                <div className="min-w-0 flex items-center gap-2">
                  <h1 className="truncate text-sm font-semibold text-slate-900">
                    {selectedId ? 'Saved question' : 'Ask Meetings'}
                  </h1>

                  {!selectedId && (
                    <span className="hidden sm:inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 max-w-[240px] truncate">
                      {activeScopeTitle ? (
                        <>
                          <FileText className="h-3 w-3 shrink-0 text-indigo-600" aria-hidden="true" />
                          <span className="truncate">{activeScopeTitle}</span>
                        </>
                      ) : (
                        <>
                          <Globe className="h-3 w-3 shrink-0 text-indigo-600" aria-hidden="true" />
                          <span>
                            {meetingsLoaded
                              ? `All ${completedMeetings.length} completed ${
                                  completedMeetings.length === 1 ? 'meeting' : 'meetings'
                                }`
                              : 'All completed meetings'}
                          </span>
                        </>
                      )}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {selectedId && selectedEntry ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleAskAgain(selectedEntry.question)}
                      className="mp-btn-press inline-flex min-h-[34px] sm:min-h-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      <RotateCw className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      <span>Ask again</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEntryToDelete(selectedEntry)}
                      className="mp-btn-press inline-flex min-h-[34px] sm:min-h-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:border-rose-200 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Delete</span>
                    </button>
                  </>
                ) : sessionTurns.length > 0 ? (
                  <button
                    type="button"
                    onClick={handleNewQuestion}
                    className="mp-btn-press inline-flex min-h-[34px] sm:min-h-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    <Plus className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                    <span>New question</span>
                  </button>
                ) : (
                  <span className="hidden sm:inline text-[11px] font-medium text-slate-500">
                    Cited Q&amp;A · Private history
                  </span>
                )}
              </div>
            </header>

            {/* Scrollable Chat Stage */}
            <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
              <div className="mx-auto max-w-3xl">
                {selectedId ? (
                  isDetailLoading ? (
                    <div aria-label="Loading saved answer" className="space-y-4 py-4 animate-pulse">
                      <div className="ml-auto h-10 w-2/3 rounded-2xl bg-indigo-100" />
                      <div className="flex items-start gap-3">
                        <div className="h-7 w-7 rounded-lg bg-slate-200" />
                        <div className="flex-1 space-y-2.5">
                          <div className="h-4 w-28 rounded-full bg-slate-200" />
                          <div className="h-3.5 w-full rounded bg-slate-200" />
                          <div className="h-3.5 w-5/6 rounded bg-slate-200" />
                        </div>
                      </div>
                    </div>
                  ) : detailNotFound ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-6 text-center">
                      <h2 className="text-sm font-semibold text-slate-900">
                        Saved entry not found
                      </h2>
                      <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-600">
                        This entry may have been deleted, or it belongs to another account or team.
                      </p>
                      <button
                        type="button"
                        onClick={handleNewQuestion}
                        className="mp-btn-press mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Start a new question</span>
                      </button>
                    </div>
                  ) : detailError ? (
                    <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50/50 p-5">
                      <div className="flex items-start gap-3">
                        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
                        <div className="space-y-2">
                          <h2 className="text-sm font-semibold text-slate-900">
                            Unable to load saved entry
                          </h2>
                          <p className="text-xs text-slate-600">{detailError}</p>
                          <button
                            type="button"
                            onClick={() => selectedId && void loadEntryDetail(selectedId)}
                            className="mp-btn-press inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                          >
                            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Retry</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : savedEntryTurn && selectedEntry ? (
                    <div key={selectedEntry.id} className="mp-panel-enter space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3.5 py-2 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <History className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          <span>
                            Saved snapshot from {formatLongDate(selectedEntry.createdAt)}
                          </span>
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Ask a new question below anytime
                        </span>
                      </div>

                      <AskChatTurn turn={savedEntryTurn} isSavedSnapshot />
                    </div>
                  ) : null
                ) : sessionTurns.length > 0 ? (
                  <div className="space-y-6">
                    {sessionTurns.map((turn, idx) => (
                      <div key={turn.id} className="space-y-6">
                        {idx > 0 && (
                          <div className="relative flex items-center justify-center">
                            <div
                              aria-hidden="true"
                              className="absolute inset-x-0 border-t border-slate-200/80"
                            />
                            <span className="relative bg-white px-2.5 text-[11px] font-medium text-slate-400">
                              Independent search
                            </span>
                          </div>
                        )}
                        <AskChatTurn
                          turn={turn}
                          elapsedSeconds={turn.status === 'loading' ? elapsedSeconds : 0}
                          onRetry={() => void submitQuestion(turn.question, urlScope.meetingId, turn.id)}
                          onWidenToAllMeetings={() => {
                            handleScopeChange('');
                            void submitQuestion(turn.question, null);
                          }}
                        />
                      </div>
                    ))}
                    <div ref={messagesEndRef} />
                  </div>
                ) : (
                  /* Empty New-Chat Stage */
                  <div className="flex flex-col items-center justify-center py-3 sm:py-5 text-center">
                    <img
                      src="/logo.png"
                      alt="MeetPilot"
                      className="h-10 w-10 rounded-xl border border-slate-200 object-cover shadow-sm"
                    />

                    <h2 className="mt-4 text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                      {activeScopeTitle
                        ? `Ask about ${activeScopeTitle}`
                        : 'Ask anything about your meetings'}
                    </h2>

                    <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-slate-600 sm:text-[13px]">
                      Get grounded answers with clickable transcript citations from your team&rsquo;s
                      completed meetings. Every question runs independently and saves to your private
                      history.
                    </p>

                    {/* Clear 3-Step Pipeline Indicator */}
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-medium text-slate-600">
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1">
                        1. Pick meeting scope below
                      </span>
                      <ArrowRight className="h-3 w-3 text-slate-400" aria-hidden="true" />
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1">
                        2. Top passages matched
                      </span>
                      <ArrowRight className="h-3 w-3 text-slate-400" aria-hidden="true" />
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1">
                        3. Answer + cited quotes
                      </span>
                    </div>

                    {/* Readiness Warning if 0 Completed Meetings Exist */}
                    {meetingsLoaded && completedMeetings.length === 0 && !urlScope.meetingId && (
                      <div className="mt-5 flex w-full max-w-lg items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-left text-xs text-amber-900">
                        <div className="min-w-0">
                          <p className="font-semibold">No completed meetings indexed yet</p>
                          <p className="mt-0.5 text-[11px] text-amber-800">
                            Ask only searches meetings whose processing status is Completed.
                          </p>
                        </div>
                        <Link
                          to="/meetings"
                          className="mp-btn-press shrink-0 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                        >
                          View meetings
                        </Link>
                      </div>
                    )}

                    {/* Clickable Starter Prompts */}
                    <div className="mt-6 w-full max-w-lg space-y-2 text-left">
                      <p className="text-[11px] font-semibold text-slate-500">
                        Try asking
                      </p>
                      <div className="space-y-1.5">
                        {starterPrompts.map((prompt) => (
                          <button
                            key={prompt}
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => {
                              if (completedMeetings.length > 0 || urlScope.meetingId) {
                                void submitQuestion(prompt);
                              } else {
                                setQuestion(prompt);
                                textareaRef.current?.focus();
                              }
                            }}
                            className="mp-btn-press flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-left text-xs font-medium text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50"
                          >
                            <span>{prompt}</span>
                            <ArrowRight
                              className="h-3.5 w-3.5 shrink-0 text-slate-400"
                              aria-hidden="true"
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Pinned Bottom Chat Composer */}
            <div className="shrink-0 border-t border-slate-200/80 bg-slate-50/60 px-3 py-3 sm:px-6 sm:py-3.5">
              <form ref={formRef} onSubmit={handleSubmit} className="mx-auto max-w-3xl">
                <div className="rounded-2xl border border-slate-300 bg-white transition-colors focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/15">
                  <label htmlFor={composerId} className="sr-only">
                    Ask a question about your completed meetings
                  </label>
                  <textarea
                    ref={textareaRef}
                    id={composerId}
                    rows={2}
                    maxLength={ASK_QUESTION_MAX_LENGTH}
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    onKeyDown={handleKeyDown}
                    disabled={isSubmitting}
                    placeholder={
                      activeScopeTitle
                        ? `Ask about ${activeScopeTitle}…`
                        : 'Ask about decisions, deadlines, owners, or blockers…'
                    }
                    className="block w-full resize-none border-0 bg-transparent px-4 pt-3 pb-1.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none disabled:opacity-60"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-3 py-2">
                    {/* In-composer Meeting Scope Selector */}
                    <div className="min-w-0 max-w-[230px] sm:max-w-[280px]">
                      <span id={scopeLabelId} className="sr-only">
                        Meeting search scope
                      </span>
                      <SelectDropdown
                        id={scopeButtonId}
                        labelId={scopeLabelId}
                        size="compact"
                        value={urlScope.meetingId ?? ''}
                        options={scopeOptions}
                        onChange={handleScopeChange}
                        disabled={isSubmitting}
                      />
                    </div>

                    {/* Right: Counter + Hint + Send */}
                    <div className="flex items-center gap-2.5 ml-auto">
                      <span className="hidden md:inline text-[11px] text-slate-400">
                        Enter to send · Shift+Enter newline
                      </span>

                      <span
                        className={`text-[11px] font-medium tabular-nums ${
                          lengthInfo.isOverLimit
                            ? 'text-rose-600'
                            : lengthInfo.isNearLimit
                              ? 'text-amber-700'
                              : 'text-slate-400'
                        }`}
                      >
                        {lengthInfo.trimmedLength}/{lengthInfo.maxLength}
                      </span>

                      <button
                        type="submit"
                        disabled={isSubmitting || !lengthInfo.canSubmit}
                        aria-label={isSubmitting ? 'Searching meetings' : 'Send question'}
                        className="mp-btn-press inline-flex min-h-[36px] sm:min-h-[32px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            <span>Searching</span>
                          </>
                        ) : (
                          <>
                            <span>Ask</span>
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <p className="mt-1.5 text-center text-[11px] text-slate-400">
                  Searches completed meetings only · Each question runs independently
                </p>
              </form>
            </div>
          </div>
        </div>
      </div>

      <DeleteHistoryConfirmDialog
        entry={entryToDelete}
        onClose={() => setEntryToDelete(null)}
        onConfirmDelete={handleConfirmDelete}
      />
    </>
  );
}
