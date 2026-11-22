import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { apiClient, ApiClientError } from '../../api/client';
import { CreatedInvitation } from '../../types/workspace';
import { Link2, X, Copy, Check, Loader2, AlertCircle, Clock } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onInviteCreated?: () => void;
}

export default function CreateInviteModal({ isOpen, onClose, onInviteCreated }: Props) {
  const { team } = useAuth();
  const [createdInvitation, setCreatedInvitation] = useState<CreatedInvitation | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleGenerateLink = async () => {
    setIsCreating(true);
    setError(null);

    try {
      const data = await apiClient.post<{ invitation: CreatedInvitation }>(
        '/api/v1/team/invitations',
      );
      setCreatedInvitation(data.invitation);
      if (onInviteCreated) {
        onInviteCreated();
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Failed to generate invite link');
      }
    } finally {
      setIsCreating(false);
    }
  };

  const handleCopy = async () => {
    if (!createdInvitation) return;
    try {
      await navigator.clipboard.writeText(createdInvitation.invitationUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Browser clipboard fallback
    }
  };

  const handleClose = () => {
    setCreatedInvitation(null);
    setError(null);
    setCopied(false);
    onClose();
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="invite-modal-title"
        className="bg-white border border-slate-200 rounded-lg shadow-lg w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150 ease-out"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Link2 className="w-3.5 h-3.5" />
            </div>
            <h2 id="invite-modal-title" className="text-xs font-semibold text-slate-900">
              Invite Team Member
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-400"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4">
          {error && (
            <div className="rounded border border-rose-200 bg-rose-50 p-2.5 flex items-start gap-2 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {!createdInvitation ? (
            <div className="space-y-4 text-center py-2">
              <p className="text-xs text-slate-600 leading-relaxed max-w-sm mx-auto">
                Generate a single-use bearer link. Anyone with this link can register or log in and join{' '}
                <strong className="text-slate-900 font-semibold">{team?.name || 'the team'}</strong> as a Member.
              </p>

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-amber-700 bg-amber-50 border border-amber-200/70 p-2 rounded-md">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>Links automatically expire after 48 hours.</span>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleGenerateLink}
                  disabled={isCreating}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-indigo-600 text-xs font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50 transition-colors"
                >
                  {isCreating ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Generating link...</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="w-3.5 h-3.5" />
                      <span>Generate Invite Link</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span>Invitation link created!</span>
                </div>
                <p className="mt-1 text-[11px] text-emerald-700 leading-relaxed">
                  Share this link privately with your colleague. It grants Member access to your team, expires in 48 hours, and can only be used once.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Invitation URL
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={createdInvitation.invitationUrl}
                    className="block w-full rounded border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 font-mono select-all focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 active:scale-[0.98] text-xs font-medium text-slate-700 shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 shrink-0"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-slate-500" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-3 py-1.5 rounded bg-slate-100 text-xs font-medium text-slate-700 hover:bg-slate-200 transition-colors"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
