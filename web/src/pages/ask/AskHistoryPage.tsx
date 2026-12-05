import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  Info,
  MessageSquareText,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { askApi } from '../../api/ask.ts';
import { ApiClientError } from '../../api/client.ts';
import type { AskHistoryEntry, AskHistorySummary } from '../../types/ask.ts';
import { formatLongDate, formatRelativeTime } from '../../utils/date.ts';
import { AskSubNav } from '../../components/ask/AskSubNav.tsx';
import { AskCitationList } from '../../components/ask/AskCitationList.tsx';
import { DeleteHistoryConfirmDialog } from '../../components/ask/DeleteHistoryConfirmDialog.tsx';
import {
  getHistoryPaginationInfo,
  getHistoryStatusLabel,
  getNextHistoryOffsetAfterDelete,
  getNextSelectedIdAfterDelete,
} from '../../components/ask/askHelpers.ts';

const PAGE_LIMIT = 20;

function HistoryListSkeleton() {
  return (
    <div aria-label="Loading history entries" className="divide-y divide-slate-100">
      {[0, 1, 2, 3, 4].map((idx) => (
        <div key={idx} className="space-y-2 p-4 animate-pulse">
          <div className="h-3.5 w-4/5 rounded bg-slate-200" />
          <div className="flex items-center gap-3">
            <div className="h-2.5 w-20 rounded bg-slate-100" />
            <div className="h-2.5 w-24 rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

function HistoryDetailSkeleton() {
  return (
    <div aria-label="Loading saved answer" className="space-y-5 p-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-5 w-3/4 rounded bg-slate-200" />
        <div className="h-3.5 w-44 rounded bg-slate-100" />
      </div>
      <div className="space-y-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-4">
        <div className="h-3.5 w-full rounded bg-slate-200" />
        <div className="h-3.5 w-5/6 rounded bg-slate-200" />
        <div className="h-3.5 w-2/3 rounded bg-slate-200" />
      </div>
    </div>
  );
}

export default function AskHistoryPage() {
  const { id: selectedId } = useParams<{ id?: string }>();
  const navigate = useNavigate();

  const [entries, setEntries] = useState<AskHistorySummary[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [isListLoading, setIsListLoading] = useState(true);
  const [isSlowRequest, setIsSlowRequest] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedEntry, setSelectedEntry] = useState<AskHistoryEntry | null>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailNotFound, setDetailNotFound] = useState(false);

  const [entryToDelete, setEntryToDelete] = useState<AskHistorySummary | null>(null);

  const listAbortRef = useRef<AbortController | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);

  const loadHistoryList = useCallback(
    async (targetOffset = offset, silent = false) => {
      listAbortRef.current?.abort();
      const controller = new AbortController();
      listAbortRef.current = controller;

      if (!silent) {
        setIsListLoading(true);
        setListError(null);
      }

      const slowTimer = !silent ? setTimeout(() => setIsSlowRequest(true), 3000) : null;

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
              : 'Unable to load your Ask history. Please try again.',
          );
        }
      } finally {
        if (slowTimer) clearTimeout(slowTimer);
        if (!silent) {
          setIsListLoading(false);
          setIsSlowRequest(false);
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
            : 'Unable to load this saved answer. Please try again.',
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

  const handleConfirmDelete = async (entryId: string) => {
    await askApi.deleteHistoryEntry(entryId);

    const nextOffset = getNextHistoryOffsetAfterDelete(offset, entries.length, PAGE_LIMIT);
    const nextSelectedId = getNextSelectedIdAfterDelete(entries, entryId, selectedId ?? null);

    setEntries((prev) => prev.filter((item) => item.id !== entryId));
    setTotal((prev) => Math.max(0, prev - 1));

    if (selectedId === entryId) {
      setSelectedEntry(null);
      if (nextSelectedId && window.innerWidth >= 1024) {
        navigate(`/ask/history/${nextSelectedId}`, { replace: true });
      } else {
        navigate('/ask/history', { replace: true });
      }
    }

    if (nextOffset !== offset) {
      setOffset(nextOffset);
    } else {
      void loadHistoryList(nextOffset, true);
    }
  };

  const pagination = getHistoryPaginationInfo(total, PAGE_LIMIT, offset);
  const hasSelectedId = Boolean(selectedId);

  return (
    <>
      <div className="mx-auto max-w-6xl space-y-5">
      {/* Header + Sub-navigation */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">Ask Meetings</h1>
            <p className="mt-0.5 text-xs text-slate-500">
              Your past questions and saved citations are private to your account.
            </p>
          </div>

          <Link
            to="/ask"
            className="mp-btn-press inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
          >
            <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ask a question</span>
          </Link>
        </div>

        <AskSubNav />
      </div>

      {/* Slow Server Banner */}
      {isSlowRequest && isListLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
          <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Waking the server… this first request after idle may take a few seconds.</span>
        </div>
      )}

      {/* Main Content Area */}
      {listError ? (
        <div className="rounded-xl border border-rose-200 bg-white p-6">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
            <div className="space-y-2">
              <h2 className="text-sm font-semibold text-slate-900">Could not load Ask history</h2>
              <p className="text-xs text-slate-600">{listError}</p>
              <button
                type="button"
                onClick={() => void loadHistoryList(offset)}
                className="mp-btn-press inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Try again</span>
              </button>
            </div>
          </div>
        </div>
      ) : !isListLoading && entries.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-500">
            <History className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-sm font-semibold text-slate-900">No saved questions yet</h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
            When you ask a question about your team&rsquo;s completed meetings, the answer and its
            cited passages are saved here automatically—visible only to you.
          </p>
          <Link
            to="/ask"
            className="mp-btn-press mt-5 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
          >
            <span>Ask your first question</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(320px,380px)_1fr] lg:items-start">
          {/* Left Column: Flat Newest-First List (hidden on mobile when an entry is opened) */}
          <section
            aria-label="Saved questions"
            className={`rounded-xl border border-slate-200 bg-white overflow-hidden ${
              hasSelectedId ? 'hidden lg:block' : 'block'
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <h2 className="text-xs font-semibold text-slate-800">Saved questions</h2>
              {!isListLoading && (
                <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                  {total} {total === 1 ? 'entry' : 'entries'}
                </span>
              )}
            </div>

            {isListLoading ? (
              <HistoryListSkeleton />
            ) : (
              <ul className="divide-y divide-slate-100">
                {entries.map((item) => {
                  const isSelected = item.id === selectedId;
                  return (
                    <li key={item.id}>
                      <Link
                        to={`/ask/history/${item.id}`}
                        aria-current={isSelected ? 'true' : undefined}
                        className={`mp-row-interactive block px-4 py-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 ${
                          isSelected ? 'bg-indigo-50/70' : 'bg-white'
                        }`}
                      >
                        <p
                          className={`line-clamp-2 text-[13px] font-medium leading-snug ${
                            isSelected ? 'text-indigo-950' : 'text-slate-900'
                          }`}
                        >
                          {item.question}
                        </p>

                        <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                          <span
                            title={formatLongDate(item.createdAt)}
                            className="text-slate-500 tabular-nums"
                          >
                            {formatRelativeTime(item.createdAt)}
                          </span>

                          <span
                            className={`inline-flex items-center gap-1.5 font-medium ${
                              item.answerable ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`h-1.5 w-1.5 rounded-full ${
                                item.answerable ? 'bg-emerald-500' : 'bg-slate-400'
                              }`}
                            />
                            {getHistoryStatusLabel(item.answerable)}
                          </span>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Pagination Footer */}
            {!isListLoading && total > PAGE_LIMIT && (
              <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-2.5">
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {pagination.startItem}&ndash;{pagination.endItem} of {total}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!pagination.canGoPrevious}
                    onClick={() => setOffset(Math.max(0, offset - PAGE_LIMIT))}
                    aria-label="Previous page"
                    className="mp-btn-press inline-flex min-h-[36px] sm:min-h-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    disabled={!pagination.canGoNext}
                    onClick={() => setOffset(offset + PAGE_LIMIT)}
                    aria-label="Next page"
                    className="mp-btn-press inline-flex min-h-[36px] sm:min-h-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Right Column: Opened Entry Detail */}
          <section
            aria-label="Saved answer detail"
            className={`${hasSelectedId ? 'block' : 'hidden lg:block'}`}
          >
            {!hasSelectedId ? (
              <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-800">Select a question to inspect</p>
                <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
                  Choose any entry from your history list to reopen its saved answer and meeting
                  citations.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Mobile Back Navigation */}
                <div className="lg:hidden">
                  <Link
                    to="/ask/history"
                    className="mp-btn-press inline-flex min-h-[36px] sm:min-h-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Back to history</span>
                  </Link>
                </div>

                {isDetailLoading ? (
                  <div className="rounded-xl border border-slate-200 bg-white">
                    <HistoryDetailSkeleton />
                  </div>
                ) : detailNotFound ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-6">
                    <h2 className="text-sm font-semibold text-slate-900">History entry not found</h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      This entry may have been deleted, or it belongs to another user or team.
                    </p>
                    <Link
                      to="/ask/history"
                      className="mp-btn-press mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Return to history</span>
                    </Link>
                  </div>
                ) : detailError ? (
                  <div className="rounded-xl border border-rose-200 bg-white p-6">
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
                ) : selectedEntry ? (
                  <div key={selectedEntry.id} className="mp-panel-enter space-y-5">
                    {/* Question + Saved Answer Card */}
                    <article className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <h2 className="max-w-[65ch] text-base font-semibold leading-snug text-slate-900 sm:text-lg">
                            {selectedEntry.question}
                          </h2>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                            <span className="tabular-nums">
                              Asked on {formatLongDate(selectedEntry.createdAt)}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1.5 font-medium ${
                                selectedEntry.answerable ? 'text-emerald-700' : 'text-slate-600'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`h-1.5 w-1.5 rounded-full ${
                                  selectedEntry.answerable ? 'bg-emerald-500' : 'bg-slate-400'
                                }`}
                              />
                              {getHistoryStatusLabel(selectedEntry.answerable)}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setEntryToDelete({
                              id: selectedEntry.id,
                              question: selectedEntry.question,
                              answerable: selectedEntry.answerable,
                              createdAt: selectedEntry.createdAt,
                            })
                          }
                          className="mp-btn-press inline-flex min-h-[36px] sm:min-h-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </div>

                      <div className="pt-4">
                        {selectedEntry.answerable ? (
                          <p className="max-w-[65ch] whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                            {selectedEntry.answer}
                          </p>
                        ) : (
                          <div className="flex items-start gap-3 rounded-lg bg-slate-50 p-4">
                            <Info
                              className="mt-0.5 h-4 w-4 shrink-0 text-slate-500"
                              aria-hidden="true"
                            />
                            <div className="space-y-1">
                              <p className="text-sm font-medium text-slate-900">
                                {selectedEntry.answer}
                              </p>
                              <p className="max-w-[65ch] text-xs leading-relaxed text-slate-600">
                                No completed meeting passage matched closely enough to support an
                                answer when this question was asked.
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    </article>

                    {/* Citation Cards */}
                    {selectedEntry.answerable && selectedEntry.citations.length > 0 && (
                      <AskCitationList citations={selectedEntry.citations} />
                    )}
                  </div>
                ) : null}
              </div>
            )}
          </section>
        </div>
      )}

      </div>

      {/* Native <dialog> Confirmation */}
      <DeleteHistoryConfirmDialog
        entry={entryToDelete}
        onClose={() => setEntryToDelete(null)}
        onConfirmDelete={handleConfirmDelete}
      />
    </>
  );
}
