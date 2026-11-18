import { useState, useEffect, useCallback, FormEvent } from 'react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useAuth } from '../../context/AuthContext';
import { apiClient, ApiClientError } from '../../api/client';
import { WorkspaceMember, InvitationMetadata } from '../../types/workspace';
import CreateInviteModal from '../../components/workspace/CreateInviteModal';
import CreateWorkspaceModal from '../../components/workspace/CreateWorkspaceModal';
import {
  Building2,
  Users,
  UserPlus,
  Mail,
  Loader2,
  AlertCircle,
  Edit2,
  Check,
  X,
  Trash2,
  Clock,
  ShieldCheck,
  Plus,
  AlertTriangle,
} from 'lucide-react';

export default function WorkspacePage() {
  const { currentWorkspace, renameWorkspace } = useWorkspace();
  const { user } = useAuth();

  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [invitations, setInvitations] = useState<InvitationMetadata[]>([]);
  const [isLoadingMembers, setIsLoadingMembers] = useState(false);
  const [isLoadingInvitations, setIsLoadingInvitations] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Rename state
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [isSavingRename, setIsSavingRename] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);

  // Invite modal state
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [isCreateWsOpen, setIsCreateWsOpen] = useState(false);

  // Revocation confirmation state
  const [confirmRevokeTarget, setConfirmRevokeTarget] = useState<InvitationMetadata | null>(null);
  const [isRevoking, setIsRevoking] = useState(false);

  const isOwner = currentWorkspace?.role === 'owner';

  const loadMembers = useCallback(async () => {
    if (!currentWorkspace) return;
    setIsLoadingMembers(true);
    try {
      const data = await apiClient.get<{ members: WorkspaceMember[] }>(
        `/api/v1/workspaces/${currentWorkspace.id}/members`,
      );
      setMembers(data.members);
    } catch (err: unknown) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      }
    } finally {
      setIsLoadingMembers(false);
    }
  }, [currentWorkspace]);

  const loadInvitations = useCallback(async () => {
    if (!currentWorkspace || !isOwner) return;
    setIsLoadingInvitations(true);
    try {
      const data = await apiClient.get<{ invitations: InvitationMetadata[] }>(
        `/api/v1/workspaces/${currentWorkspace.id}/invitations`,
      );
      setInvitations(data.invitations);
    } catch {
      // Members cannot view invitations
    } finally {
      setIsLoadingInvitations(false);
    }
  }, [currentWorkspace, isOwner]);

  // Clean stale data and load active workspace data
  useEffect(() => {
    setMembers([]);
    setInvitations([]);
    setError(null);
    setIsRenaming(false);
    setConfirmRevokeTarget(null);

    if (currentWorkspace) {
      loadMembers();
      if (isOwner) {
        loadInvitations();
      }
    }
  }, [currentWorkspace?.id, isOwner, loadMembers, loadInvitations]);

  const handleStartRename = () => {
    if (!currentWorkspace) return;
    setRenameValue(currentWorkspace.name);
    setRenameError(null);
    setIsRenaming(true);
  };

  const handleSaveRename = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentWorkspace) return;
    const trimmed = renameValue.trim();
    if (!trimmed) {
      setRenameError('Workspace name cannot be empty');
      return;
    }

    setIsSavingRename(true);
    setRenameError(null);
    try {
      await renameWorkspace(currentWorkspace.id, trimmed);
      setIsRenaming(false);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setRenameError(err.message);
      } else {
        setRenameError('Failed to rename workspace');
      }
    } finally {
      setIsSavingRename(false);
    }
  };

  const handleExecuteRevoke = async () => {
    if (!currentWorkspace || !confirmRevokeTarget) return;
    setIsRevoking(true);
    setError(null);
    try {
      await apiClient.delete(
        `/api/v1/workspaces/${currentWorkspace.id}/invitations/${confirmRevokeTarget.id}`,
      );
      setConfirmRevokeTarget(null);
      await loadInvitations();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Failed to revoke invitation');
      }
    } finally {
      setIsRevoking(false);
    }
  };

  if (!currentWorkspace) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-8 text-center max-w-md mx-auto mt-12 shadow-sm">
        <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
          <Building2 className="w-6 h-6" />
        </div>
        <h3 className="text-sm font-semibold text-slate-900">No workspace selected</h3>
        <p className="mt-1 text-xs text-slate-500 leading-relaxed">
          You don&apos;t have an active workspace. Create a new workspace or switch using the dropdown above.
        </p>
        <button
          type="button"
          onClick={() => setIsCreateWsOpen(true)}
          className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-indigo-600 text-xs font-medium text-white shadow-sm hover:bg-indigo-700 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Create Workspace</span>
        </button>

        <CreateWorkspaceModal
          isOpen={isCreateWsOpen}
          onClose={() => setIsCreateWsOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Page Header */}
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">Workspace Settings</h1>
        <p className="text-xs text-slate-500 mt-1">
          Manage workspace members, invitations, and workspace profile.
        </p>
      </div>

      {error && (
        <div className="rounded border border-rose-200 bg-rose-50 p-3 flex items-start gap-2.5 text-xs text-rose-800">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* 1. Workspace Profile Card */}
      <div className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Building2 className="w-3.5 h-3.5" />
            </div>
            <h2 className="text-xs font-semibold text-slate-900">Workspace Profile</h2>
          </div>
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${
              isOwner
                ? 'bg-indigo-50 text-indigo-800 border border-indigo-200/60'
                : 'bg-slate-100 text-slate-700 border border-slate-200'
            }`}
          >
            {isOwner ? 'Owner' : 'Member'}
          </span>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-medium text-slate-500">Workspace Name</span>
              {!isRenaming ? (
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-sm font-semibold text-slate-900">{currentWorkspace.name}</span>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={handleStartRename}
                      className="p-1 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-100 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-500"
                      aria-label="Rename workspace"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                <form onSubmit={handleSaveRename} className="mt-1 space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      disabled={isSavingRename}
                      className="block w-full max-w-xs rounded border border-slate-300 px-2.5 py-1 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                    <button
                      type="submit"
                      disabled={isSavingRename || !renameValue.trim()}
                      className="p-1 rounded bg-indigo-600 text-white hover:bg-indigo-700 active:scale-[0.98] disabled:opacity-50 transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-500"
                      aria-label="Save"
                    >
                      {isSavingRename ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsRenaming(false)}
                      disabled={isSavingRename}
                      className="p-1 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-100 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-500"
                      aria-label="Cancel"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {renameError && <p className="text-[11px] text-rose-600">{renameError}</p>}
                </form>
              )}
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-500">Created On</span>
              <span className="block text-xs text-slate-700 mt-1 tabular-nums">
                {new Date(currentWorkspace.createdAt).toLocaleDateString(undefined, {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Member Directory Card */}
      <div className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Users className="w-3.5 h-3.5" />
            </div>
            <div>
              <h2 className="text-xs font-semibold text-slate-900">Members</h2>
              <span className="text-[11px] text-slate-500 tabular-nums">{members.length} team member(s)</span>
            </div>
          </div>

          {isOwner && (
            <button
              type="button"
              onClick={() => setIsInviteModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-indigo-700 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Create invite link</span>
            </button>
          )}
        </div>

        {isLoadingMembers ? (
          <div className="p-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
            <span>Loading members...</span>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {members.map((m) => {
              const isCurrentUser = m.id === user?.id;
              const initials = (m.displayName || m.email).slice(0, 2).toUpperCase();

              return (
                <div key={m.id} className="px-5 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-full bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[11px] flex items-center justify-center">
                      {initials}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-medium text-slate-900">
                          {m.displayName || 'User'}
                        </span>
                        {isCurrentUser && (
                          <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-medium">
                            You
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-slate-500">
                        <Mail className="w-3 h-3 text-slate-400" />
                        <span>{m.email}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span
                      className={`text-[11px] font-medium px-2 py-0.5 rounded ${
                        m.role === 'owner'
                          ? 'bg-indigo-50 text-indigo-700 border border-indigo-200/60'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      {m.role === 'owner' ? 'Owner' : 'Member'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Invitation Management Card (Owner Only) */}
      {isOwner && (
        <div className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/50 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-6 h-6 rounded bg-amber-50 text-amber-600 flex items-center justify-center">
                <ShieldCheck className="w-3.5 h-3.5" />
              </div>
              <div>
                <h2 className="text-xs font-semibold text-slate-900">Invitation Links</h2>
                <span className="text-[11px] text-slate-500">48-hour single-use bearer invitations</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsInviteModalOpen(true)}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 focus-visible:outline-none focus-visible:underline"
            >
              + New Invite
            </button>
          </div>

          {isLoadingInvitations ? (
            <div className="p-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              <span>Loading invitations...</span>
            </div>
          ) : invitations.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No invitation links generated yet. Click &quot;Create invite link&quot; to invite a colleague.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-100 font-medium">
                  <tr>
                    <th className="px-5 py-2.5">Created</th>
                    <th className="px-5 py-2.5">Expires</th>
                    <th className="px-5 py-2.5">Invited By</th>
                    <th className="px-5 py-2.5">Status</th>
                    <th className="px-5 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {invitations.map((inv) => {
                    let statusLabel = 'Pending';
                    let statusColor = 'bg-amber-50 text-amber-800 border-amber-200/60';

                    if (inv.isAccepted) {
                      statusLabel = 'Accepted';
                      statusColor = 'bg-emerald-50 text-emerald-800 border-emerald-200/60';
                    } else if (inv.isRevoked) {
                      statusLabel = 'Revoked';
                      statusColor = 'bg-rose-50 text-rose-800 border-rose-200/60';
                    } else if (inv.isExpired) {
                      statusLabel = 'Expired';
                      statusColor = 'bg-slate-100 text-slate-600 border-slate-200';
                    }

                    const canRevoke = !inv.isAccepted && !inv.isRevoked && !inv.isExpired;

                    return (
                      <tr key={inv.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-5 py-3 text-slate-600 tabular-nums">
                          {new Date(inv.createdAt).toLocaleString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-5 py-3 text-slate-500 tabular-nums">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                            {new Date(inv.expiresAt).toLocaleString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-slate-600">
                          {inv.invitedBy ? (
                            <div className="flex flex-col">
                              <span className="font-medium text-slate-900 text-[11px]">
                                {inv.invitedBy.displayName}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {inv.invitedBy.email}
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400 text-[11px]">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3">
                          <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-medium border ${statusColor}`}>
                            {statusLabel}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right">
                          {canRevoke && (
                            <button
                              type="button"
                              onClick={() => setConfirmRevokeTarget(inv)}
                              className="inline-flex items-center gap-1 text-[11px] text-rose-600 hover:text-rose-700 font-medium px-2 py-1 rounded hover:bg-rose-50 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-rose-500"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Revoke</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Confirmation Dialog for Revoking Invitation */}
      {confirmRevokeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white border border-slate-200 rounded-lg shadow-lg w-full max-w-sm overflow-hidden p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Revoke Invitation?</h3>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  Anyone who has received this link will no longer be able to use it to join the workspace. This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConfirmRevokeTarget(null)}
                disabled={isRevoking}
                className="px-3 py-1.5 rounded text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteRevoke}
                disabled={isRevoking}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-rose-600 text-xs font-medium text-white hover:bg-rose-700 active:scale-[0.98] disabled:opacity-50 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                {isRevoking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                <span>Revoke Invitation</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invite Modal */}
      <CreateInviteModal
        isOpen={isInviteModalOpen}
        onClose={() => setIsInviteModalOpen(false)}
        onInviteCreated={loadInvitations}
      />
    </div>
  );
}
