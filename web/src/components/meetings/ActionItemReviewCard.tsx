import { useState, useId, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  Pencil,
  RotateCcw,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { actionItemsApi } from '../../api/actionItems.ts';
import { ApiClientError } from '../../api/client.ts';
import type { MeetingActionItem } from '../../types/meeting.ts';
import type { TaskPriority, TaskStatus } from '../../types/task.ts';
import type { TeamMember, TeamRole } from '../../types/workspace.ts';
import { PriorityIndicator, getAvatarColor } from '../tasks/TaskRow.tsx';
import { SelectDropdown, type SelectDropdownOption } from './SelectDropdown.tsx';
import {
  formatActionDueDateOrUnknown,
  formatTranscriptOwnerNotice,
  getActionItemAssigneeCapabilities,
  getActionItemChipInfo,
  getConvertedTaskStatusInfo,
  getEditableAssigneeMembers,
} from './analysisHelpers.ts';
import { EvidenceBadge, TranscriptQuoteBlock } from './AnalysisPanels.tsx';

interface ActionItemReviewCardProps {
  item: MeetingActionItem;
  teamMembers: TeamMember[];
  currentUserId?: string;
  currentRole?: TeamRole | null;
  onItemUpdated: (updated: MeetingActionItem) => void;
  onItemConverted: (actionItemId: string, taskId: string, taskStatus: TaskStatus) => void;
}

const CHIP_STYLES = {
  pending: {
    pill: 'border-amber-200/80 bg-amber-50 text-amber-800',
    Icon: Clock,
  },
  approved: {
    pill: 'border-emerald-200/80 bg-emerald-50 text-emerald-800',
    Icon: CheckCircle2,
  },
  rejected: {
    pill: 'border-rose-200/80 bg-rose-50 text-rose-800',
    Icon: XCircle,
  },
  converted: {
    pill: 'border-indigo-200/80 bg-indigo-50 text-indigo-700',
    Icon: CheckCircle2,
  },
} as const;

function getMemberInitials(name?: string, email?: string): string {
  if (name && name.trim()) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.trim().slice(0, 2).toUpperCase();
  }
  if (email) {
    return email.slice(0, 2).toUpperCase();
  }
  return '??';
}

function PrioritySignalBars({ priority }: { priority: TaskPriority }) {
  if (priority === 'high') {
    return (
      <svg className="h-3.5 w-3.5 text-rose-600" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <rect x="2" y="10" width="3" height="4" rx="0.5" />
        <rect x="6.5" y="6" width="3" height="8" rx="0.5" />
        <rect x="11" y="2" width="3" height="12" rx="0.5" />
      </svg>
    );
  }
  if (priority === 'medium') {
    return (
      <svg className="h-3.5 w-3.5 text-amber-600" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <rect x="2" y="10" width="3" height="4" rx="0.5" />
        <rect x="6.5" y="6" width="3" height="8" rx="0.5" />
        <rect x="11" y="2" width="3" height="12" rx="0.5" className="opacity-25" />
      </svg>
    );
  }
  return (
    <svg className="h-3.5 w-3.5 text-slate-400" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <rect x="2" y="10" width="3" height="4" rx="0.5" />
      <rect x="6.5" y="6" width="3" height="8" rx="0.5" className="opacity-25" />
      <rect x="11" y="2" width="3" height="12" rx="0.5" className="opacity-25" />
    </svg>
  );
}

const PRIORITY_OPTIONS: ReadonlyArray<SelectDropdownOption<TaskPriority>> = [
  { value: 'low', label: 'Low', leading: <PrioritySignalBars priority="low" /> },
  { value: 'medium', label: 'Medium', leading: <PrioritySignalBars priority="medium" /> },
  { value: 'high', label: 'High', leading: <PrioritySignalBars priority="high" /> },
];

function MemberAvatarMini({
  userId,
  name,
  email,
}: {
  userId: string;
  name?: string;
  email?: string;
}) {
  return (
    <span
      className={`inline-flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-semibold ${getAvatarColor(
        userId,
      )}`}
      aria-hidden="true"
    >
      {getMemberInitials(name, email)}
    </span>
  );
}

export function ActionItemReviewCard({
  item,
  teamMembers,
  currentUserId,
  currentRole,
  onItemUpdated,
  onItemConverted,
}: ActionItemReviewCardProps) {
  const formHeadingId = useId();
  const titleId = useId();
  const titleErrId = useId();
  const descId = useId();
  const dueDateId = useId();
  const priorityId = useId();
  const priorityLabelId = useId();
  const assigneeId = useId();
  const assigneeLabelId = useId();
  const assigneeHintId = useId();
  const convertAssigneeId = useId();
  const convertAssigneeLabelId = useId();

  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(item.title);
  const [draftDescription, setDraftDescription] = useState(item.description ?? '');
  const [draftDueDate, setDraftDueDate] = useState(item.dueDate ?? '');
  const [draftPriority, setDraftPriority] = useState<TaskPriority>(item.priority);
  const [draftAssigneeId, setDraftAssigneeId] = useState<string>(item.assignedUserId ?? '');
  const [titleError, setTitleError] = useState<string | null>(null);

  const [isPickingConvertAssignee, setIsPickingConvertAssignee] = useState(false);
  const [convertAssigneeUserId, setConvertAssigneeUserId] = useState<string>(
    item.assignedUserId ?? teamMembers[0]?.id ?? '',
  );

  const [pendingAction, setPendingAction] = useState<
    'save' | 'approve' | 'reject' | 'reopen' | 'convert' | null
  >(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<string>('');

  const chip = getActionItemChipInfo(item.status, item.convertedTaskId);
  const chipStyle = CHIP_STYLES[chip.key];
  const ChipIcon = chipStyle.Icon;

  const isConverted = Boolean(item.convertedTaskId);
  const taskStatusInfo = isConverted
    ? getConvertedTaskStatusInfo(item.convertedTaskStatus)
    : null;
  const isBusy = pendingAction !== null;

  const dueDateDisplay = formatActionDueDateOrUnknown(item.dueDate);
  const transcriptOwnerNotice = formatTranscriptOwnerNotice(item.suggestedOwnerText);
  const assignedMember = item.assignedUserId
    ? teamMembers.find((m) => m.id === item.assignedUserId)
    : undefined;

  const capabilities = getActionItemAssigneeCapabilities({
    currentRole,
    currentUserId,
    assignedUserId: item.assignedUserId,
    assignedDisplayName: assignedMember?.displayName,
  });
  const isOwner = capabilities.canAssignAnyMember;

  const editableAssignees = getEditableAssigneeMembers(
    teamMembers,
    currentRole,
    currentUserId,
  );

  const editAssigneeOptions: SelectDropdownOption<string>[] = [
    {
      value: '',
      label: 'Unassigned (Unknown)',
      leading: (
        <span
          className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-dashed border-slate-300 bg-slate-50 text-slate-400"
          aria-hidden="true"
        >
          <User className="h-3 w-3" />
        </span>
      ),
    },
    ...(capabilities.isBlockedForMember && item.assignedUserId
      ? [
          {
            value: item.assignedUserId,
            label: assignedMember?.displayName || 'Assigned to teammate',
            description: 'Teammate (locked for members)',
            disabled: true,
            leading: (
              <MemberAvatarMini
                userId={item.assignedUserId}
                name={assignedMember?.displayName}
                email={assignedMember?.email}
              />
            ),
          },
        ]
      : []),
    ...editableAssignees.map((member) => ({
      value: member.id,
      label: `${member.displayName}${member.id === currentUserId ? ' (You)' : ''}`,
      description: isOwner ? (member.role === 'owner' ? 'Owner' : 'Member') : undefined,
      leading: (
        <MemberAvatarMini
          userId={member.id}
          name={member.displayName}
          email={member.email}
        />
      ),
    })),
  ];

  const convertAssigneeOptions: SelectDropdownOption<string>[] = teamMembers.map((member) => ({
    value: member.id,
    label: `${member.displayName}${member.id === currentUserId ? ' (You)' : ''}`,
    description: member.role === 'owner' ? 'Owner' : 'Member',
    leading: (
      <MemberAvatarMini
        userId={member.id}
        name={member.displayName}
        email={member.email}
      />
    ),
  }));

  const openInlineEdit = () => {
    if (isConverted || isBusy) return;
    setDraftTitle(item.title);
    setDraftDescription(item.description ?? '');
    setDraftDueDate(item.dueDate ?? '');
    setDraftPriority(item.priority);
    setDraftAssigneeId(item.assignedUserId ?? '');
    setTitleError(null);
    setActionError(null);
    setIsPickingConvertAssignee(false);
    setIsEditing(true);
  };

  const cancelInlineEdit = () => {
    setIsEditing(false);
    setTitleError(null);
    setActionError(null);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (isConverted || isBusy) return;

    const trimmedTitle = draftTitle.trim();
    if (!trimmedTitle) {
      setTitleError('Title is required.');
      return;
    }

    setPendingAction('save');
    setTitleError(null);
    setActionError(null);

    try {
      const payload = {
        title: trimmedTitle,
        description: draftDescription.trim() ? draftDescription.trim() : null,
        dueDate: draftDueDate ? draftDueDate : null,
        priority: draftPriority,
        ...(isOwner || draftAssigneeId === '' || draftAssigneeId === currentUserId
          ? { assignedUserId: draftAssigneeId || null }
          : {}),
      };

      const res = await actionItemsApi.updateActionItem(item.id, payload);
      onItemUpdated({
        ...res.actionItem,
        convertedTaskId: item.convertedTaskId ?? null,
      });
      setIsEditing(false);
      setLiveStatus('Action item changes saved.');
    } catch (err: unknown) {
      setActionError(
        err instanceof ApiClientError ? err.message : 'Unable to save action item changes.',
      );
    } finally {
      setPendingAction(null);
    }
  };

  const runTransition = async (kind: 'approve' | 'reject' | 'reopen') => {
    if (isConverted || isBusy) return;
    setPendingAction(kind);
    setActionError(null);
    setIsPickingConvertAssignee(false);

    try {
      const res =
        kind === 'approve'
          ? await actionItemsApi.approveActionItem(item.id)
          : kind === 'reject'
            ? await actionItemsApi.rejectActionItem(item.id)
            : await actionItemsApi.reopenActionItem(item.id);

      onItemUpdated({
        ...res.actionItem,
        convertedTaskId: item.convertedTaskId ?? null,
      });
      setLiveStatus(
        kind === 'approve'
          ? 'Action item approved.'
          : kind === 'reject'
            ? 'Action item rejected.'
            : 'Action item reopened to pending.',
      );
    } catch (err: unknown) {
      setActionError(
        err instanceof ApiClientError ? err.message : `Unable to ${kind} action item.`,
      );
    } finally {
      setPendingAction(null);
    }
  };

  const handleConvert = async (explicitAssigneeId?: string) => {
    if (isConverted || isBusy) return;

    if (capabilities.isBlockedForMember) {
      setActionError(capabilities.convertBlockedMessage);
      return;
    }

    if (isOwner && !item.assignedUserId && !explicitAssigneeId) {
      setConvertAssigneeUserId(teamMembers[0]?.id ?? '');
      setActionError(null);
      setIsPickingConvertAssignee(true);
      return;
    }

    setPendingAction('convert');
    setActionError(null);

    try {
      const payload =
        isOwner && !item.assignedUserId && explicitAssigneeId
          ? { assigneeUserId: explicitAssigneeId }
          : {};
      const res = await actionItemsApi.convertActionItem(item.id, payload);
      setIsPickingConvertAssignee(false);
      onItemConverted(item.id, res.task.id, res.task.status);
      setLiveStatus('Action item converted to task.');
    } catch (err: unknown) {
      setActionError(
        err instanceof ApiClientError ? err.message : 'Unable to convert action item to task.',
      );
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <article
      className={`scroll-mt-20 space-y-2.5 rounded-xl border bg-white p-3.5 sm:p-4 mp-card-interactive ${
        isConverted
          ? 'border-indigo-200/75 bg-indigo-50/15'
          : item.status === 'rejected'
            ? 'border-slate-200/80 bg-slate-50/35'
            : 'border-slate-200'
      }`}
    >
      <div role="status" aria-live="polite" className="sr-only">
        {liveStatus}
      </div>

      {/* Zone 1: Header (Title & Description | Status & Evidence Chips) */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-4">
        <div className="min-w-0 flex-1 space-y-0.5">
          <h3 className="max-w-[65ch] text-sm font-semibold leading-snug text-slate-900">
            {item.title}
          </h3>
          {item.description?.trim() && !isEditing && (
            <p className="max-w-[65ch] text-xs leading-relaxed text-slate-600">
              {item.description}
            </p>
          )}
        </div>

        <div className="order-first sm:order-last flex flex-wrap items-center sm:justify-end gap-1.5 shrink-0">
            <span
              key={chip.key}
              className={`mp-chip-transition inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${chipStyle.pill}`}
            >
              <ChipIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{chip.label}</span>
            </span>
            {taskStatusInfo && (
              <span
                key={taskStatusInfo.status}
                className={`mp-chip-transition inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  taskStatusInfo.tone === 'emerald'
                    ? 'border-emerald-200/80 bg-emerald-50 text-emerald-800'
                    : taskStatusInfo.tone === 'indigo'
                      ? 'border-indigo-200/80 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-slate-100 text-slate-700'
                }`}
              >
                {taskStatusInfo.status === 'completed' ? (
                  <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                ) : (
                  <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                )}
                <span>{taskStatusInfo.label}</span>
              </span>
            )}
            <EvidenceBadge evidenceVerified={item.evidenceVerified} />
        </div>
      </div>

      {/* Zone 2: Inline Edit Form OR Compact Split Body (Quote left | Properties right) */}
      {isEditing ? (
        <form
          onSubmit={handleSaveEdit}
          aria-labelledby={formHeadingId}
          className="mp-panel-enter -mx-3.5 sm:-mx-4 space-y-3 border-y border-slate-200/80 bg-slate-50/75 px-3.5 py-3 sm:px-4 sm:py-3.5"
        >
          <div className="flex items-center justify-between">
            <h4 id={formHeadingId} className="text-xs font-semibold text-slate-800">
              Edit action item
            </h4>
            <button
              type="button"
              onClick={cancelInlineEdit}
              disabled={isBusy}
              aria-label="Cancel editing"
              className="mp-btn-press inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/60 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor={titleId} className="block text-xs font-medium text-slate-700 mb-1">
                Title <span className="text-rose-600" aria-hidden="true">*</span>
              </label>
              <input
                id={titleId}
                name="title"
                type="text"
                required
                maxLength={500}
                value={draftTitle}
                onChange={(e) => {
                  setDraftTitle(e.target.value);
                  if (titleError) setTitleError(null);
                }}
                disabled={isBusy}
                aria-invalid={Boolean(titleError)}
                aria-describedby={titleError ? titleErrId : undefined}
                className="block w-full min-h-[44px] sm:min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              {titleError && (
                <p id={titleErrId} role="alert" className="mt-1 text-xs text-rose-700">
                  {titleError}
                </p>
              )}
            </div>

            <div>
              <label htmlFor={descId} className="block text-xs font-medium text-slate-700 mb-1">
                Description
              </label>
              <textarea
                id={descId}
                name="description"
                rows={2}
                maxLength={10000}
                value={draftDescription}
                onChange={(e) => setDraftDescription(e.target.value)}
                disabled={isBusy}
                placeholder="Optional context or acceptance notes"
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  id={priorityLabelId}
                  htmlFor={priorityId}
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Priority
                </label>
                <SelectDropdown
                  id={priorityId}
                  labelId={priorityLabelId}
                  value={draftPriority}
                  options={PRIORITY_OPTIONS}
                  onChange={setDraftPriority}
                  disabled={isBusy}
                />
              </div>

              <div>
                <label htmlFor={dueDateId} className="block text-xs font-medium text-slate-700 mb-1">
                  Due date
                </label>
                <input
                  id={dueDateId}
                  name="dueDate"
                  type="date"
                  value={draftDueDate}
                  onChange={(e) => setDraftDueDate(e.target.value)}
                  disabled={isBusy}
                  className="block w-full min-w-0 min-h-[44px] sm:min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-base sm:text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label
                  id={assigneeLabelId}
                  htmlFor={assigneeId}
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Proposed assignee
                </label>
                <SelectDropdown
                  id={assigneeId}
                  labelId={assigneeLabelId}
                  describedById={assigneeHintId}
                  value={draftAssigneeId}
                  options={editAssigneeOptions}
                  onChange={setDraftAssigneeId}
                  disabled={isBusy}
                  align="right"
                />
                <p id={assigneeHintId} className="mt-1 text-[11px] leading-snug text-slate-500">
                  {capabilities.editAssigneeHint}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={cancelInlineEdit}
              disabled={isBusy}
              className="mp-btn-press min-h-[40px] sm:min-h-[34px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isBusy}
              className="mp-btn-press inline-flex min-h-[40px] sm:min-h-[34px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1"
            >
              {pendingAction === 'save' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Save changes</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-[1fr_248px] gap-3 md:gap-4 items-start">
          {/* Left: Verbatim Quote + Transcript Owner Hint */}
          <div className="min-w-0 space-y-1.5">
            <TranscriptQuoteBlock
              excerpt={item.sourceExcerpt}
              evidenceVerified={item.evidenceVerified}
            />
            {!item.assignedUserId && (
              <p className="text-[11px] text-slate-500">
                {transcriptOwnerNotice.text}
              </p>
            )}
          </div>

          {/* Right: Structured Properties Panel (Priority, Due date, Proposed assignee) */}
          <dl className="grid grid-cols-[112px_1fr] items-center gap-x-2 gap-y-2 border-t border-slate-100 pt-2.5 md:border-t-0 md:border-l md:border-slate-100 md:pt-0 md:pl-4 text-xs">
            <dt className="text-slate-500">Priority</dt>
            <dd className="min-w-0">
              <PriorityIndicator priority={item.priority} />
            </dd>

            <dt className="text-slate-500">Due date</dt>
            <dd
              className={`min-w-0 truncate ${
                dueDateDisplay.isKnown
                  ? 'font-medium text-slate-800 tabular-nums'
                  : 'text-slate-500'
              }`}
            >
              {dueDateDisplay.label}
            </dd>

            <dt className="text-slate-500">Proposed assignee</dt>
            <dd className="min-w-0">
              {item.assignedUserId ? (
                <span
                  className="inline-flex max-w-full items-center gap-1.5 font-medium text-slate-800"
                  title={assignedMember?.displayName || 'Team member'}
                >
                  <span
                    className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[9px] font-semibold ${getAvatarColor(
                      item.assignedUserId,
                    )}`}
                  >
                    {getMemberInitials(assignedMember?.displayName, assignedMember?.email)}
                  </span>
                  <span className="truncate">
                    {assignedMember?.displayName || 'Team member'}
                  </span>
                </span>
              ) : (
                <span className="text-slate-500">Unknown</span>
              )}
            </dd>
          </dl>
        </div>
      )}

      {/* Inline Assignee Picker when Owner Converts an Unassigned Item */}
      {isPickingConvertAssignee && !isConverted && (
        <div className="mp-panel-enter flex flex-col sm:flex-row sm:items-end gap-2.5 rounded-lg border border-indigo-200/80 bg-indigo-50/40 p-3">
          <div className="flex-1">
            <label
              id={convertAssigneeLabelId}
              htmlFor={convertAssigneeId}
              className="block text-xs font-medium text-indigo-950 mb-1"
            >
              Select assignee for the new task
            </label>
            <SelectDropdown
              id={convertAssigneeId}
              labelId={convertAssigneeLabelId}
              value={convertAssigneeUserId}
              options={convertAssigneeOptions}
              onChange={setConvertAssigneeUserId}
              disabled={isBusy || teamMembers.length === 0}
              placeholder="No team members found"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPickingConvertAssignee(false)}
              disabled={isBusy}
              className="mp-btn-press min-h-[38px] sm:min-h-[34px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleConvert(convertAssigneeUserId)}
              disabled={isBusy || !convertAssigneeUserId}
              className="mp-btn-press inline-flex min-h-[38px] sm:min-h-[34px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              {pendingAction === 'convert' && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>Confirm &amp; convert</span>
            </button>
          </div>
        </div>
      )}

      {/* Error Message */}
      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Zone 3: Unified Action Bar */}
      {!isEditing && (
        <footer className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-t border-slate-100 pt-2.5">
          {/* Left: Quiet Context / Status Note */}
          <div className="min-w-0 text-xs">
            {isConverted ? (
              <span
                className={`inline-flex items-center gap-1.5 font-medium ${
                  taskStatusInfo?.status === 'completed'
                    ? 'text-emerald-700'
                    : 'text-indigo-700'
                }`}
              >
                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {taskStatusInfo?.status === 'completed'
                    ? 'Task completed · edits are locked'
                    : taskStatusInfo?.status === 'in_progress'
                      ? 'Task in progress · edits are locked'
                      : 'Converted to a task — edits are locked'}
                </span>
              </span>
            ) : item.status === 'approved' && !isPickingConvertAssignee ? (
              capabilities.isBlockedForMember && capabilities.convertBlockedMessage ? (
                actionError !== capabilities.convertBlockedMessage && (
                  <span className="inline-flex items-start gap-1.5 text-slate-600">
                    <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span>{capabilities.convertBlockedMessage}</span>
                  </span>
                )
              ) : !item.assignedUserId ? (
                <span className="text-slate-500">{capabilities.unassignedConvertHint}</span>
              ) : null
            ) : null}
          </div>

          {/* Right: Clean Button Hierarchy (Secondary -> Primary CTA) */}
          <div className="flex flex-wrap items-center sm:justify-end gap-2 shrink-0">
            {isConverted && item.convertedTaskId ? (
              <Link
                to={`/tasks?taskId=${item.convertedTaskId}`}
                className="mp-btn-press inline-flex min-h-[38px] sm:min-h-[32px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <span>View task</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  onClick={openInlineEdit}
                  disabled={isBusy}
                  className="mp-btn-press inline-flex min-h-[38px] sm:min-h-[32px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <Pencil className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>Edit</span>
                </button>

                {(item.status === 'approved' || item.status === 'rejected') && (
                  <button
                    type="button"
                    onClick={() => void runTransition('reopen')}
                    disabled={isBusy}
                    className="mp-btn-press inline-flex min-h-[38px] sm:min-h-[32px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    {pendingAction === 'reopen' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <RotateCcw className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    )}
                    <span>Reopen</span>
                  </button>
                )}

                {item.status === 'pending' && (
                  <>
                    <button
                      type="button"
                      onClick={() => void runTransition('reject')}
                      disabled={isBusy}
                      className="mp-btn-press inline-flex min-h-[38px] sm:min-h-[32px] items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      {pendingAction === 'reject' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>Reject</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void runTransition('approve')}
                      disabled={isBusy}
                      className="mp-btn-press inline-flex min-h-[38px] sm:min-h-[32px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
                    >
                      {pendingAction === 'approve' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>Approve</span>
                    </button>
                  </>
                )}

                {item.status === 'approved' && (
                  <button
                    type="button"
                    onClick={() => void handleConvert()}
                    disabled={isBusy}
                    aria-disabled={capabilities.isBlockedForMember}
                    className={`mp-btn-press inline-flex min-h-[38px] sm:min-h-[32px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 ${
                      capabilities.isBlockedForMember
                        ? 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-500 focus-visible:ring-slate-400'
                        : 'bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 focus-visible:ring-indigo-500'
                    }`}
                  >
                    {pendingAction === 'convert' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : capabilities.isBlockedForMember ? (
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>Convert to task</span>
                  </button>
                )}
              </>
            )}
          </div>
        </footer>
      )}
    </article>
  );
}
