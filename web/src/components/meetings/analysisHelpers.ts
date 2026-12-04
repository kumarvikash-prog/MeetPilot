import type {
  JobStage,
  MeetingActionItem,
  ProcessingStatus,
} from '../../types/meeting.ts';
import type { TaskStatus } from '../../types/task.ts';
import type { TeamMember, TeamRole } from '../../types/workspace.ts';

export type MeetingTabKey = 'summary' | 'action_items' | 'decisions' | 'transcript';

export function getDefaultMeetingTab(hasAnalysis: boolean): MeetingTabKey {
  return hasAnalysis ? 'summary' : 'transcript';
}

export function formatSuggestedOwner(text: string | null): {
  label: string;
  isSpecified: boolean;
} {
  const trimmed = (text ?? '').trim();
  if (!trimmed) {
    return { label: 'Not specified', isSpecified: false };
  }
  return { label: trimmed, isSpecified: true };
}

export function formatActionDueDate(dueDate: string | null): string | null {
  if (!dueDate) return null;
  const trimmed = dueDate.trim();
  if (!trimmed) return null;

  const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoDateMatch) {
    const year = Number(isoDateMatch[1]);
    const monthIndex = Number(isoDateMatch[2]) - 1;
    const day = Number(isoDateMatch[3]);
    const utcDate = new Date(Date.UTC(year, monthIndex, day));
    if (
      utcDate.getUTCFullYear() === year &&
      utcDate.getUTCMonth() === monthIndex &&
      utcDate.getUTCDate() === day
    ) {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(utcDate);
    }
    return trimmed;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(parsed);
}

export function getEvidenceBadgeInfo(evidenceVerified: boolean): {
  label: 'Verified quote' | 'Unverified';
  tone: 'emerald' | 'rose';
  title: string;
} {
  if (evidenceVerified) {
    return {
      label: 'Verified quote',
      tone: 'emerald',
      title: 'Quote verified verbatim against the transcript',
    };
  }
  return {
    label: 'Unverified',
    tone: 'rose',
    title: 'Could not confirm this quote verbatim in the transcript',
  };
}

export function getAnalysisUnavailableCopy(
  status: ProcessingStatus,
  stage: JobStage,
): {
  title: string;
  description: string;
} {
  if (status === 'failed') {
    return {
      title: 'Analysis did not finish',
      description:
        'Processing stopped before AI analysis could be saved. Review the error banner above or view the raw transcript.',
    };
  }

  if (status === 'queued' || status === 'processing') {
    const stageCopy =
      stage === 'extracting'
        ? 'Extracting transcript text before running analysis.'
        : stage === 'analyzing'
          ? 'Generating the summary, decisions, and proposed action items.'
          : 'Waiting in queue to analyze this transcript.';
    return {
      title: 'Analysis in progress',
      description: `${stageCopy} Results will appear automatically when ready.`,
    };
  }

  return {
    title: 'No AI analysis available yet',
    description:
      'Summary, decisions, and proposed action items appear here once analysis completes.',
  };
}

export type ActionItemChipKey = 'pending' | 'approved' | 'rejected' | 'converted';

export function getActionItemChipInfo(
  status: MeetingActionItem['status'],
  convertedTaskId?: string | null,
): {
  key: ActionItemChipKey;
  label: 'Pending' | 'Approved' | 'Rejected' | 'Converted';
  tone: 'amber' | 'emerald' | 'rose' | 'indigo';
} {
  if (convertedTaskId) {
    return { key: 'converted', label: 'Converted', tone: 'indigo' };
  }
  if (status === 'approved') {
    return { key: 'approved', label: 'Approved', tone: 'emerald' };
  }
  if (status === 'rejected') {
    return { key: 'rejected', label: 'Rejected', tone: 'rose' };
  }
  return { key: 'pending', label: 'Pending', tone: 'amber' };
}

export function formatActionDueDateOrUnknown(dueDate: string | null): {
  label: string;
  isKnown: boolean;
} {
  const formatted = formatActionDueDate(dueDate);
  if (!formatted) {
    return { label: 'Unknown', isKnown: false };
  }
  return { label: formatted, isKnown: true };
}

export function formatTranscriptOwnerNotice(suggestedOwnerText: string | null): {
  text: string;
  isKnown: boolean;
} {
  const trimmed = (suggestedOwnerText ?? '').trim();
  if (!trimmed) {
    return {
      text: 'Suggested owner (from transcript): Unknown',
      isKnown: false,
    };
  }
  return {
    text: `Suggested owner (from transcript): ${trimmed} — not assigned`,
    isKnown: true,
  };
}

export function getConvertedTaskStatusInfo(
  taskStatus?: TaskStatus | null,
): {
  status: TaskStatus;
  label: 'Task to do' | 'Task in progress' | 'Task completed';
  tone: 'slate' | 'indigo' | 'emerald';
} {
  if (taskStatus === 'completed') {
    return { status: 'completed', label: 'Task completed', tone: 'emerald' };
  }
  if (taskStatus === 'in_progress') {
    return { status: 'in_progress', label: 'Task in progress', tone: 'indigo' };
  }
  return { status: 'todo', label: 'Task to do', tone: 'slate' };
}

export function getSummaryActionItemBadge(item: MeetingActionItem): {
  label: string;
  tone: 'amber' | 'emerald' | 'rose' | 'indigo' | 'slate';
  dotClass: string;
} {
  if (item.convertedTaskId) {
    const taskInfo = getConvertedTaskStatusInfo(item.convertedTaskStatus);
    if (taskInfo.status === 'completed') {
      return { label: taskInfo.label, tone: 'emerald', dotClass: 'bg-emerald-500' };
    }
    if (taskInfo.status === 'in_progress') {
      return { label: taskInfo.label, tone: 'indigo', dotClass: 'bg-indigo-500' };
    }
    return { label: taskInfo.label, tone: 'slate', dotClass: 'bg-slate-400' };
  }
  if (item.status === 'approved') {
    return { label: 'Approved', tone: 'emerald', dotClass: 'bg-emerald-500' };
  }
  if (item.status === 'rejected') {
    return { label: 'Rejected', tone: 'rose', dotClass: 'bg-rose-400' };
  }
  return { label: 'Pending', tone: 'amber', dotClass: 'bg-amber-400' };
}

export function getActionItemSummaryCounts(items: ReadonlyArray<MeetingActionItem>): {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  converted: number;
  tasksCompleted: number;
  tasksInProgress: number;
} {
  let pending = 0;
  let approved = 0;
  let rejected = 0;
  let converted = 0;
  let tasksCompleted = 0;
  let tasksInProgress = 0;

  for (const item of items) {
    const chip = getActionItemChipInfo(item.status, item.convertedTaskId);
    if (chip.key === 'converted') {
      converted += 1;
      if (item.convertedTaskStatus === 'completed') tasksCompleted += 1;
      else if (item.convertedTaskStatus === 'in_progress') tasksInProgress += 1;
    } else if (chip.key === 'approved') {
      approved += 1;
    } else if (chip.key === 'rejected') {
      rejected += 1;
    } else {
      pending += 1;
    }
  }

  return {
    total: items.length,
    pending,
    approved,
    rejected,
    converted,
    tasksCompleted,
    tasksInProgress,
  };
}

export interface ActionItemAssigneeCapabilities {
  canAssignAnyMember: boolean;
  canConvert: boolean;
  isBlockedForMember: boolean;
  convertBlockedMessage: string | null;
  unassignedConvertHint: string;
  editAssigneeHint: string;
}

export function getEditableAssigneeMembers(
  teamMembers: ReadonlyArray<TeamMember>,
  currentRole?: TeamRole | null,
  currentUserId?: string,
): TeamMember[] {
  if (currentRole === 'owner') {
    return [...teamMembers];
  }
  if (!currentUserId) {
    return [];
  }
  return teamMembers.filter((m) => m.id === currentUserId);
}

export function getActionItemAssigneeCapabilities(params: {
  currentRole?: TeamRole | null;
  currentUserId?: string;
  assignedUserId: string | null;
  assignedDisplayName?: string | null;
}): ActionItemAssigneeCapabilities {
  const isOwner = params.currentRole === 'owner';
  const isAssignedToOther =
    Boolean(params.assignedUserId) && params.assignedUserId !== params.currentUserId;
  const isBlockedForMember = !isOwner && isAssignedToOther;

  const ownerName = params.assignedDisplayName?.trim() || 'another teammate';

  return {
    canAssignAnyMember: isOwner,
    canConvert: !isBlockedForMember,
    isBlockedForMember,
    convertBlockedMessage: isBlockedForMember
      ? `Assigned to ${ownerName} — only ${ownerName} or a team owner can convert this item to a task.`
      : null,
    unassignedConvertHint: isOwner
      ? 'Unassigned — choose any team member when converting.'
      : 'Unassigned — converting assigns the new task to you.',
    editAssigneeHint: isOwner
      ? 'Owners can assign any team member or leave unassigned.'
      : 'Members can only assign themselves or leave unassigned.',
  };
}
