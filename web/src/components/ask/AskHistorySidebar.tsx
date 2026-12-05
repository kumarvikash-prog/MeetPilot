import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Lock,
  Plus,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import type { AskHistorySummary } from '../../types/ask.ts';
import { formatLongDate, formatRelativeTime } from '../../utils/date.ts';
import { getHistoryPaginationInfo, getHistoryStatusLabel } from './askHelpers.ts';

interface AskHistorySidebarProps {
  entries: ReadonlyArray<AskHistorySummary>;
  total: number;
  offset: number;
  pageLimit: number;
  selectedId: string | undefined;
  isLoading: boolean;
  errorMessage: string | null;
  onRetryLoad: () => void;
  onPageChange: (nextOffset: number) => void;
  onNewQuestion: () => void;
  onSelectEntry: (entryId: string) => void;
  onRequestDelete: (entry: AskHistorySummary) => void;
  onCloseMobileDrawer?: () => void;
}

function SidebarListSkeleton() {
  return (
    <div aria-label="Loading saved history" className="space-y-1 p-2">
      {[0, 1, 2, 3, 4].map((idx) => (
        <div key={idx} className="space-y-2 rounded-lg px-2.5 py-2.5 animate-pulse">
          <div className="h-3.5 w-11/12 rounded bg-slate-200" />
          <div className="flex items-center justify-between">
            <div className="h-2.5 w-14 rounded bg-slate-100" />
            <div className="h-2.5 w-16 rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AskHistorySidebar({
  entries,
  total,
  offset,
  pageLimit,
  selectedId,
  isLoading,
  errorMessage,
  onRetryLoad,
  onPageChange,
  onNewQuestion,
  onSelectEntry,
  onRequestDelete,
  onCloseMobileDrawer,
}: AskHistorySidebarProps) {
  const pagination = getHistoryPaginationInfo(total, pageLimit, offset);

  return (
    <div className="flex h-full flex-col bg-slate-50/70">
      {/* Top Action: New Question */}
      <div className="shrink-0 space-y-2.5 border-b border-slate-200/80 p-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onNewQuestion}
            className="mp-btn-press flex flex-1 min-h-[38px] sm:min-h-[34px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-[0_1px_2px_rgb(15_23_42/0.04)] hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Plus className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
            <span>New question</span>
          </button>

          {onCloseMobileDrawer && (
            <button
              type="button"
              onClick={onCloseMobileDrawer}
              aria-label="Close history panel"
              className="lg:hidden mp-btn-press inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between px-0.5 text-[11px] text-slate-500">
          <span className="font-semibold text-slate-700">Your history</span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Lock className="h-3 w-3 text-slate-400" aria-hidden="true" />
            <span>Private · {total}</span>
          </span>
        </div>
      </div>

      {/* Scrollable Entries List */}
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {errorMessage ? (
          <div className="m-1 rounded-lg border border-rose-200 bg-white p-3 text-xs">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <div className="space-y-2">
                <p className="font-medium text-slate-900">Could not load history</p>
                <p className="text-[11px] leading-relaxed text-slate-600">{errorMessage}</p>
                <button
                  type="button"
                  onClick={onRetryLoad}
                  className="mp-btn-press inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <RotateCw className="h-3 w-3" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            </div>
          </div>
        ) : isLoading ? (
          <SidebarListSkeleton />
        ) : entries.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-xs font-medium text-slate-700">No saved questions yet</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Every answer you ask is stored privately here so you can revisit its citations anytime.
            </p>
          </div>
        ) : (
          <ul aria-label="Saved questions" className="space-y-1">
            {entries.map((item) => {
              const isSelected = item.id === selectedId;
              return (
                <li key={item.id} className="group relative">
                  <Link
                    to={`/ask/history/${item.id}`}
                    onClick={() => onSelectEntry(item.id)}
                    aria-current={isSelected ? 'true' : undefined}
                    className={`block rounded-lg px-2.5 py-2 pr-8 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      isSelected
                        ? 'bg-indigo-50/90 text-indigo-950 ring-1 ring-inset ring-indigo-200/80'
                        : 'text-slate-800 hover:bg-slate-100/90'
                    }`}
                  >
                    <p
                      className={`line-clamp-2 text-xs font-medium leading-snug ${
                        isSelected ? 'text-indigo-950' : 'text-slate-900'
                      }`}
                    >
                      {item.question}
                    </p>

                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                      <span
                        title={formatLongDate(item.createdAt)}
                        className="text-slate-500 tabular-nums"
                      >
                        {formatRelativeTime(item.createdAt)}
                      </span>

                      <span
                        title={getHistoryStatusLabel(item.answerable)}
                        className={`inline-flex items-center gap-1 font-medium ${
                          item.answerable ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.answerable ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        />
                        <span>{item.answerable ? 'Grounded' : 'No match'}</span>
                      </span>
                    </div>
                  </Link>

                  <button
                    type="button"
                    aria-label={`Delete "${item.question}"`}
                    title="Delete entry"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onRequestDelete(item);
                    }}
                    className={`mp-btn-press absolute right-1.5 top-2 inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-opacity hover:bg-rose-50 hover:text-rose-600 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      isSelected
                        ? 'opacity-100'
                        : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Pagination Footer */}
      {!isLoading && total > pageLimit && (
        <div className="shrink-0 flex items-center justify-between gap-2 border-t border-slate-200/80 bg-white/70 px-3 py-2">
          <span className="text-[11px] text-slate-500 tabular-nums">
            {pagination.startItem}&ndash;{pagination.endItem} of {total}
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!pagination.canGoPrevious}
              onClick={() => onPageChange(Math.max(0, offset - pageLimit))}
              aria-label="Previous history page"
              className="mp-btn-press inline-flex h-7 items-center gap-0.5 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={!pagination.canGoNext}
              onClick={() => onPageChange(offset + pageLimit)}
              aria-label="Next history page"
              className="mp-btn-press inline-flex h-7 items-center gap-0.5 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
