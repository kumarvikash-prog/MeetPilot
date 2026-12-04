import { useState, useEffect, useRef, useCallback, useId } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import type { AskHistorySummary } from '../../types/ask.ts';

interface DeleteHistoryConfirmDialogProps {
  entry: AskHistorySummary | null;
  onClose: () => void;
  onConfirmDelete: (entryId: string) => Promise<void>;
}

let cachedSupportsDisplayTransition: boolean | undefined;

function canTransitionDisplay(): boolean {
  if (cachedSupportsDisplayTransition !== undefined) {
    return cachedSupportsDisplayTransition;
  }
  if (
    typeof window === 'undefined' ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
    !document.body
  ) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  const initialDisplay = getComputedStyle(probe).display;
  probe.style.display = 'none';
  cachedSupportsDisplayTransition =
    initialDisplay === 'block' && getComputedStyle(probe).display === 'block';
  probe.remove();
  return cachedSupportsDisplayTransition;
}

function supportsTopLayerExit(): boolean {
  return typeof window !== 'undefined' && Boolean(window.CSS?.supports?.('overlay', 'auto')) && canTransitionDisplay();
}

export function DeleteHistoryConfirmDialog({
  entry,
  onClose,
  onConfirmDelete,
}: DeleteHistoryConfirmDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pointerDownOutsideRef = useRef(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const closeTopLayer = useCallback(async () => {
    const dialog = dialogRef.current;
    if (!dialog || !dialog.open) {
      onClose();
      return;
    }

    if (!supportsTopLayerExit()) {
      dialog.setAttribute('data-closing', '');
      const animations = dialog.getAnimations({ subtree: true });
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((resolve) => setTimeout(resolve, 400)),
        ]);
      }
      dialog.removeAttribute('data-closing');
    }

    if (dialog.open) {
      dialog.close();
    }
    onClose();
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (entry) {
      setIsDeleting(false);
      setErrorMessage(null);
      dialog.removeAttribute('data-closing');
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [entry]);

  const isOutsideBounds = (e: React.PointerEvent<HTMLDialogElement>, dialog: HTMLDialogElement) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  const handleConfirm = async () => {
    if (!entry || isDeleting) return;
    setIsDeleting(true);
    setErrorMessage(null);
    try {
      await onConfirmDelete(entry.id);
      await closeTopLayer();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to delete this history entry.';
      setErrorMessage(msg);
      setIsDeleting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="mp-dialog w-[calc(100vw-2rem)] max-w-md"
      onCancel={(e) => {
        e.preventDefault();
        if (!isDeleting) {
          void closeTopLayer();
        }
      }}
      onPointerDown={(e) => {
        const dialog = dialogRef.current;
        if (!dialog || isDeleting) return;
        pointerDownOutsideRef.current = isOutsideBounds(e, dialog);
      }}
      onPointerUp={(e) => {
        const dialog = dialogRef.current;
        if (!dialog || isDeleting) return;
        if (pointerDownOutsideRef.current && isOutsideBounds(e, dialog)) {
          void closeTopLayer();
        }
        pointerDownOutsideRef.current = false;
      }}
    >
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-lg">
        <div className="flex items-start gap-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-rose-100 bg-rose-50 text-rose-600">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>

          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-sm font-semibold text-slate-900">
              Delete history entry
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Remove this saved question from your private history?
            </p>
            {entry && (
              <p className="mt-2 line-clamp-2 rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800">
                &ldquo;{entry.question}&rdquo;
              </p>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                {errorMessage}
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            autoFocus
            onClick={() => void closeTopLayer()}
            disabled={isDeleting}
            className="mp-btn-press rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={isDeleting}
            className="mp-btn-press inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 disabled:opacity-50"
          >
            {isDeleting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
            <span>{isDeleting ? 'Deleting...' : 'Delete entry'}</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}
