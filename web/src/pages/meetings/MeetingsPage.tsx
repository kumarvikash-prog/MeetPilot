import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Upload,
  FileText,
  ChevronRight,
  ChevronLeft,
  AlertCircle,
  RotateCw,
  Clock,
  Search,
  Calendar,
  Filter,
  ArrowUpDown,
} from 'lucide-react';
import { meetingsApi } from '../../api/meetings.ts';
import type { Meeting, MeetingUploadResponse } from '../../types/meeting.ts';
import { MeetingStatusBadge } from '../../components/meetings/MeetingStatusBadge.tsx';
import { UploadTranscriptPanel } from '../../components/meetings/UploadTranscriptPanel.tsx';
import { FilterDropdown, type FilterOption } from '../../components/meetings/FilterDropdown.tsx';
import { formatShortDate, formatRelativeTime } from '../../utils/date.ts';

const PAGE_LIMIT = 20;

type TimeFilter = 'all' | '7d' | '30d';
type StatusFilter = 'all' | 'completed' | 'processing' | 'failed';
type SortOption = 'newest' | 'oldest';

const TIME_OPTIONS: ReadonlyArray<FilterOption<TimeFilter>> = [
  { value: 'all', label: 'Any time' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
];

const STATUS_OPTIONS: ReadonlyArray<FilterOption<StatusFilter>> = [
  { value: 'all', label: 'All statuses' },
  { value: 'completed', label: 'Completed' },
  { value: 'processing', label: 'Processing' },
  { value: 'failed', label: 'Failed' },
];

const SORT_OPTIONS: ReadonlyArray<FilterOption<SortOption>> = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
];

export default function MeetingsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  const [isLoading, setIsLoading] = useState(true);
  const [isSlowRequest, setIsSlowRequest] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(() => searchParams.get('upload') === '1');

  useEffect(() => {
    if (searchParams.get('upload') === '1') {
      setIsUploadOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('upload');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const abortControllerRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);

  const loadMeetings = useCallback(
    async (silent = false) => {
      if (silent && inFlightRef.current) {
        return;
      }

      if (!silent) {
        abortControllerRef.current?.abort();
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      inFlightRef.current = true;

      if (!silent) {
        setIsLoading(true);
        setErrorMessage(null);
      }

      const slowTimer = !silent ? setTimeout(() => setIsSlowRequest(true), 3000) : null;

      try {
        const res = await meetingsApi.listMeetings(
          { limit: PAGE_LIMIT, offset },
          controller.signal,
        );
        setMeetings(res.meetings);
        setTotal(res.total);
        setErrorMessage(null);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
        if (!silent) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Unable to load meetings right now.',
          );
        }
      } finally {
        if (slowTimer) clearTimeout(slowTimer);
        if (!controller.signal.aborted && abortControllerRef.current === controller) {
          inFlightRef.current = false;
          if (!silent) {
            setIsSlowRequest(false);
            setIsLoading(false);
          }
        }
      }
    },
    [offset],
  );

  useEffect(() => {
    void loadMeetings(false);
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [loadMeetings]);

  // Poll silently while any meeting on the current page is queued or processing
  const hasActiveJobs = meetings.some(
    (m) => m.status === 'queued' || m.status === 'processing',
  );

  useEffect(() => {
    if (!hasActiveJobs) return;
    const interval = setInterval(() => {
      void loadMeetings(true);
    }, 4000);
    return () => clearInterval(interval);
  }, [hasActiveJobs, loadMeetings]);

  const filteredMeetings = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const now = Date.now();
    const maxAgeMs =
      timeFilter === '7d'
        ? 7 * 24 * 60 * 60 * 1000
        : timeFilter === '30d'
          ? 30 * 24 * 60 * 60 * 1000
          : null;

    const list = meetings.filter((meeting) => {
      if (query && !meeting.title.toLowerCase().includes(query)) {
        return false;
      }

      if (statusFilter === 'completed' && meeting.status !== 'completed') {
        return false;
      }
      if (
        statusFilter === 'processing' &&
        meeting.status !== 'processing' &&
        meeting.status !== 'queued'
      ) {
        return false;
      }
      if (statusFilter === 'failed' && meeting.status !== 'failed') {
        return false;
      }

      if (maxAgeMs !== null) {
        const createdMs = new Date(meeting.createdAt).getTime();
        if (!Number.isNaN(createdMs) && now - createdMs > maxAgeMs) {
          return false;
        }
      }

      return true;
    });

    if (sortBy === 'oldest') {
      return [...list].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      );
    }

    return list;
  }, [meetings, searchQuery, timeFilter, statusFilter, sortBy]);

  const handleUploadSuccess = (result: MeetingUploadResponse) => {
    setIsUploadOpen(false);
    navigate(`/meetings/${result.meeting.id}`, { state: { justUploaded: true } });
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 || timeFilter !== 'all' || statusFilter !== 'all';

  const handleResetFilters = () => {
    setSearchQuery('');
    setTimeFilter('all');
    setStatusFilter('all');
    setSortBy('newest');
  };

  const canGoPrevious = offset > 0;
  const canGoNext = offset + PAGE_LIMIT < total;
  const currentPage = Math.floor(offset / PAGE_LIMIT) + 1;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200/80 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Meetings</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Upload meeting transcripts to track processing and review extracted text.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsUploadOpen((prev) => !prev)}
          aria-expanded={isUploadOpen}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] self-start sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
        >
          <Upload aria-hidden="true" className="w-4 h-4" />
          <span>Upload transcript</span>
        </button>
      </div>

      {/* Inline Upload Dropzone Panel */}
      {isUploadOpen && (
        <UploadTranscriptPanel
          onClose={() => setIsUploadOpen(false)}
          onSuccess={handleUploadSuccess}
        />
      )}

      {/* Search, Filter & Sort Toolbar (inspired by reference) */}
      {!isLoading && !errorMessage && meetings.length > 0 && (
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
              <Search
                aria-hidden="true"
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search meetings"
                aria-label="Search meetings"
                className="block w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-2 text-base sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <FilterDropdown
              label="Filter by date"
              value={timeFilter}
              options={TIME_OPTIONS}
              icon={<Calendar aria-hidden="true" className="w-3.5 h-3.5 text-slate-500" />}
              onChange={setTimeFilter}
            />

            <FilterDropdown
              label="Filter by status"
              value={statusFilter}
              options={STATUS_OPTIONS}
              icon={<Filter aria-hidden="true" className="w-3.5 h-3.5 text-slate-500" />}
              onChange={setStatusFilter}
            />
          </div>

          <div className="self-end md:self-auto">
            <FilterDropdown
              label="Sort meetings"
              value={sortBy}
              options={SORT_OPTIONS}
              align="right"
              icon={<ArrowUpDown aria-hidden="true" className="w-3.5 h-3.5 text-slate-500" />}
              onChange={setSortBy}
            />
          </div>
        </div>
      )}

      {/* Slow server wake-up hint (D22, §5.3) */}
      {isSlowRequest && isLoading && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
        >
          <Clock aria-hidden="true" className="w-4 h-4 text-amber-700 shrink-0" />
          <span>Waking the server… This first request may take a moment.</span>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading ? (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden divide-y divide-slate-100">
          {[1, 2, 3, 4].map((idx) => (
            <div key={idx} className="px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 flex-1">
                <div className="w-9 h-9 rounded-lg bg-slate-100 animate-pulse motion-reduce:animate-none shrink-0" />
                <div className="space-y-2 flex-1">
                  <div
                    className="h-4 bg-slate-200 rounded animate-pulse motion-reduce:animate-none"
                    style={{ width: `${30 + (idx * 17) % 35}%` }}
                  />
                  <div className="h-3 w-36 bg-slate-100 rounded animate-pulse motion-reduce:animate-none" />
                </div>
              </div>
              <div className="w-24 h-6 bg-slate-100 rounded-full animate-pulse motion-reduce:animate-none shrink-0" />
            </div>
          ))}
        </div>
      ) : errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-white p-8 text-center space-y-3"
        >
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertCircle aria-hidden="true" className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Could not load meetings</h2>
            <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadMeetings(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <RotateCw aria-hidden="true" className="w-3.5 h-3.5" />
            <span>Try again</span>
          </button>
        </div>
      ) : meetings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 sm:p-12 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
            <FileText aria-hidden="true" className="w-5 h-5" />
          </div>
          <h2 className="mt-3 text-sm font-semibold text-slate-900">No meetings uploaded yet</h2>
          <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
            Upload a plain-text transcript (.txt) to extract its text and prepare it for analysis.
          </p>
          {!isUploadOpen && (
            <div className="mt-5">
              <button
                type="button"
                onClick={() => setIsUploadOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <Upload aria-hidden="true" className="w-3.5 h-3.5 text-slate-500" />
                <span>Select .txt file</span>
              </button>
            </div>
          )}
        </div>
      ) : filteredMeetings.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-900">No matching meetings</p>
          <p className="text-xs text-slate-500">
            Try clearing your search or adjusting the date and status filters.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 active:scale-[0.98] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Structured Table (Meeting, Date, Action items, Status, Last updated) */}
          <div className="hidden md:block rounded-xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/75 text-xs font-medium text-slate-500">
                  <th scope="col" className="py-3 pl-5 pr-3 font-medium">
                    Meeting
                  </th>
                  <th scope="col" className="py-3 px-3 font-medium whitespace-nowrap">
                    Date
                  </th>
                  <th scope="col" className="py-3 px-3 font-medium whitespace-nowrap">
                    Action items
                  </th>
                  <th scope="col" className="py-3 px-3 font-medium whitespace-nowrap">
                    Status
                  </th>
                  <th scope="col" className="py-3 px-3 font-medium whitespace-nowrap">
                    Last updated
                  </th>
                  <th scope="col" className="py-3 pl-3 pr-5 text-right font-medium">
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredMeetings.map((meeting) => (
                  <tr
                    key={meeting.id}
                    className="group hover:bg-slate-50/80 transition-colors duration-150 ease-[var(--ease-out)]"
                  >
                    <td className="py-3.5 pl-5 pr-3">
                      <Link
                        to={`/meetings/${meeting.id}`}
                        className="flex items-center gap-3 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-md"
                      >
                        <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-500 group-hover:bg-indigo-50 group-hover:text-indigo-600 flex items-center justify-center shrink-0 transition-colors duration-150">
                          <FileText aria-hidden="true" className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 group-hover:text-indigo-700 truncate transition-colors duration-150">
                            {meeting.title}
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            Uploaded by {meeting.uploadedBy?.displayName || 'Team member'}
                          </div>
                        </div>
                      </Link>
                    </td>
                    <td className="py-3.5 px-3 text-slate-600 whitespace-nowrap tabular-nums">
                      <time dateTime={meeting.createdAt}>{formatShortDate(meeting.createdAt)}</time>
                    </td>
                    <td className="py-3.5 px-3 text-slate-500 whitespace-nowrap tabular-nums">
                      —
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <MeetingStatusBadge
                        status={meeting.status}
                        stage={meeting.stage}
                        hasAnalysis={meeting.hasAnalysis}
                      />
                    </td>
                    <td className="py-3.5 px-3 text-slate-500 whitespace-nowrap tabular-nums">
                      <time dateTime={meeting.updatedAt}>
                        {formatRelativeTime(meeting.updatedAt)}
                      </time>
                    </td>
                    <td className="py-3.5 pl-3 pr-5 text-right">
                      <Link
                        to={`/meetings/${meeting.id}`}
                        aria-label={`Open ${meeting.title}`}
                        className="inline-flex items-center justify-center rounded-md p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        <ChevronRight aria-hidden="true" className="w-4 h-4" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List (<md) */}
          <div className="md:hidden rounded-xl border border-slate-200 bg-white overflow-hidden divide-y divide-slate-100">
            {filteredMeetings.map((meeting) => (
              <Link
                key={meeting.id}
                to={`/meetings/${meeting.id}`}
                className="group flex items-start justify-between gap-3 px-4 py-3.5 hover:bg-slate-50/80 transition-colors duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center shrink-0 mt-0.5">
                    <FileText aria-hidden="true" className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {meeting.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                      <span>{formatShortDate(meeting.createdAt)}</span>
                      <span aria-hidden="true" className="text-slate-300">
                        •
                      </span>
                      <span>Updated {formatRelativeTime(meeting.updatedAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="shrink-0">
                  <MeetingStatusBadge
                    status={meeting.status}
                    stage={meeting.stage}
                    hasAnalysis={meeting.hasAnalysis}
                  />
                </div>
              </Link>
            ))}
          </div>

          {total > PAGE_LIMIT && (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
              <div className="text-xs text-slate-500 font-medium tabular-nums">
                Showing <span className="font-semibold text-slate-700">{offset + 1}</span> to{' '}
                <span className="font-semibold text-slate-700">
                  {Math.min(offset + PAGE_LIMIT, total)}
                </span>{' '}
                of <span className="font-semibold text-slate-700">{total}</span> meetings
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto">
                <span className="text-xs text-slate-500 mr-2 tabular-nums">
                  Page <span className="font-semibold text-slate-700">{currentPage}</span> of{' '}
                  <span className="font-semibold text-slate-700">{totalPages}</span>
                </span>

                <button
                  type="button"
                  onClick={() => setOffset(Math.max(0, offset - PAGE_LIMIT))}
                  disabled={!canGoPrevious}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <ChevronLeft aria-hidden="true" className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOffset(offset + PAGE_LIMIT)}
                  disabled={!canGoNext}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed transition-[background-color,transform] duration-150 ease-[var(--ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <span>Next</span>
                  <ChevronRight aria-hidden="true" className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
