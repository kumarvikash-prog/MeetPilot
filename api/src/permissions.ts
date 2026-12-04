import { ForbiddenError } from './utils/errors.js';

export type WorkspaceRole = 'owner' | 'member';
export type TeamRole = WorkspaceRole;

export type TaskAction =
  | 'tasks:view'
  | 'tasks:create'
  | 'tasks:edit'
  | 'tasks:change_assignee'
  | 'tasks:delete';

export type MeetingAction =
  | 'meetings:view'
  | 'meetings:upload'
  | 'meetings:rename'
  | 'meetings:retry';

export type ActionItemAction =
  | 'action_items:review'
  | 'action_items:assign'
  | 'action_items:convert';

export type AskAction = 'ask:query' | 'ask:history';

export type WorkspaceAction =
  | 'workspace:view'
  | 'workspace:rename'
  | 'team:view'
  | 'team:rename'
  | 'team:transfer_ownership'
  | 'team:delete'
  | 'members:view'
  | 'invitations:create'
  | 'invitations:list'
  | 'invitations:revoke'
  | TaskAction
  | MeetingAction
  | ActionItemAction
  | AskAction;

export type TeamAction = WorkspaceAction;

const permissionsMap: Record<WorkspaceAction, Record<WorkspaceRole, boolean>> = {
  'workspace:view': {
    owner: true,
    member: true,
  },
  'workspace:rename': {
    owner: true,
    member: false,
  },
  'team:view': {
    owner: true,
    member: true,
  },
  'team:rename': {
    owner: true,
    member: false,
  },
  'team:transfer_ownership': {
    owner: true,
    member: false,
  },
  'team:delete': {
    owner: true,
    member: false,
  },
  'members:view': {
    owner: true,
    member: true,
  },
  'invitations:create': {
    owner: true,
    member: false,
  },
  'invitations:list': {
    owner: true,
    member: false,
  },
  'invitations:revoke': {
    owner: true,
    member: false,
  },
  'tasks:view': {
    owner: true,
    member: true,
  },
  'tasks:change_assignee': {
    owner: true,
    member: false,
  },
  'tasks:create': {
    owner: true,
    member: true,
  },
  'tasks:edit': {
    owner: true,
    member: true,
  },
  'tasks:delete': {
    owner: true,
    member: true,
  },
  'meetings:view': {
    owner: true,
    member: true,
  },
  'meetings:upload': {
    owner: true,
    member: true,
  },
  'meetings:rename': {
    owner: true,
    member: true,
  },
  'meetings:retry': {
    owner: true,
    member: true,
  },
  'action_items:review': {
    owner: true,
    member: true,
  },
  'action_items:assign': {
    owner: true,
    member: true,
  },
  'action_items:convert': {
    owner: true,
    member: true,
  },
  'ask:query': {
    owner: true,
    member: true,
  },
  'ask:history': {
    owner: true,
    member: true,
  },
};

export function can(role: WorkspaceRole, action: WorkspaceAction): boolean {
  return permissionsMap[action]?.[role] ?? false;
}

export function assertPermission(role: WorkspaceRole, action: WorkspaceAction): void {
  if (!can(role, action)) {
    throw new ForbiddenError(`Insufficient permissions to perform ${action}`);
  }
}

// ---------------------------------------------------------------------------
// Step 3.1: Task Authorization Rules (§5.1, D4, D5)
// ---------------------------------------------------------------------------

export interface TaskPermissionContext {
  task?: {
    creatorUserId: string;
    assigneeUserId: string;
  };
  targetAssigneeUserId?: string;
  patch?: {
    assigneeUserId?: string;
  };
}

// Explicit separate rule: only owners can change task assignees
export function canChangeTaskAssignee(role: TeamRole): boolean {
  return role === 'owner';
}

export function assertCanChangeTaskAssignee(role: TeamRole): void {
  if (!canChangeTaskAssignee(role)) {
    throw new ForbiddenError('Only team owners can change task assignees');
  }
}

// Manual task creation: Owner creates for any member; Member for self only (D4)
export function canCreateTask(
  actor: { role: TeamRole; userId: string },
  targetAssigneeUserId: string,
): boolean {
  if (actor.role === 'owner') {
    return true;
  }
  return actor.userId === targetAssigneeUserId;
}

export function assertCanCreateTask(
  actor: { role: TeamRole; userId: string },
  targetAssigneeUserId: string,
): void {
  if (!canCreateTask(actor, targetAssigneeUserId)) {
    throw new ForbiddenError('Members can only create tasks assigned to themselves');
  }
}

// Task editing: Owner edits any task; Member edits tasks assigned to them (§5.1)
export function canEditTask(
  actor: { role: TeamRole; userId: string },
  task: { assigneeUserId: string },
): boolean {
  if (actor.role === 'owner') {
    return true;
  }
  return task.assigneeUserId === actor.userId;
}

export function assertCanEditTask(
  actor: { role: TeamRole; userId: string },
  task: { assigneeUserId: string },
): void {
  if (!canEditTask(actor, task)) {
    throw new ForbiddenError('Members can only edit tasks assigned to them');
  }
}

// Task deletion: Owner deletes any task; Member only tasks created by self AND still assigned to self (D5)
export function canDeleteTask(
  actor: { role: TeamRole; userId: string },
  task: { creatorUserId: string; assigneeUserId: string },
): boolean {
  if (actor.role === 'owner') {
    return true;
  }
  return (
    task.creatorUserId === actor.userId &&
    task.assigneeUserId === actor.userId
  );
}

export function assertCanDeleteTask(
  actor: { role: TeamRole; userId: string },
  task: { creatorUserId: string; assigneeUserId: string },
): void {
  if (!canDeleteTask(actor, task)) {
    throw new ForbiddenError(
      'Members can only delete tasks they created that are still assigned to them',
    );
  }
}

// Unified task permission dispatcher for table-driven testing and middleware
export function canTask(
  actor: { role: TeamRole; userId: string },
  action: TaskAction,
  context?: TaskPermissionContext,
): boolean {
  switch (action) {
    case 'tasks:view':
      return can(actor.role, 'tasks:view');
    case 'tasks:change_assignee':
      return canChangeTaskAssignee(actor.role);
    case 'tasks:create':
      if (!context?.targetAssigneeUserId) {
        return false;
      }
      return canCreateTask(actor, context.targetAssigneeUserId);
    case 'tasks:edit':
      if (!context?.task) {
        return false;
      }
      // If the patch attempts to change assignee, explicitly check assignee-change permission first
      if (
        context.patch?.assigneeUserId !== undefined &&
        context.patch.assigneeUserId !== context.task.assigneeUserId
      ) {
        if (!canChangeTaskAssignee(actor.role)) {
          return false;
        }
      }
      return canEditTask(actor, context.task);
    case 'tasks:delete':
      if (!context?.task) {
        return false;
      }
      return canDeleteTask(actor, context.task);
    default:
      return false;
  }
}

export function assertTaskPermission(
  actor: { role: TeamRole; userId: string },
  action: TaskAction,
  context?: TaskPermissionContext,
): void {
  switch (action) {
    case 'tasks:view':
      assertPermission(actor.role, 'tasks:view');
      break;
    case 'tasks:change_assignee':
      assertCanChangeTaskAssignee(actor.role);
      break;
    case 'tasks:create':
      if (!context?.targetAssigneeUserId) {
        throw new ForbiddenError('Target assignee context required for task creation');
      }
      assertCanCreateTask(actor, context.targetAssigneeUserId);
      break;
    case 'tasks:edit':
      if (!context?.task) {
        throw new ForbiddenError('Task context required for task editing');
      }
      if (
        context.patch?.assigneeUserId !== undefined &&
        context.patch.assigneeUserId !== context.task.assigneeUserId
      ) {
        assertCanChangeTaskAssignee(actor.role);
      }
      assertCanEditTask(actor, context.task);
      break;
    case 'tasks:delete':
      if (!context?.task) {
        throw new ForbiddenError('Task context required for task deletion');
      }
      assertCanDeleteTask(actor, context.task);
      break;
  }
}

// ---------------------------------------------------------------------------
// Step 6.1: Action Item Review Rules (§5.1)
// ---------------------------------------------------------------------------

// Owners can set any member or null; Members can only set themselves or null
export function canSetActionItemAssignee(
  actor: { role: TeamRole; userId: string },
  targetAssigneeUserId: string | null,
): boolean {
  if (targetAssigneeUserId === null) {
    return true;
  }
  if (actor.role === 'owner') {
    return true;
  }
  return targetAssigneeUserId === actor.userId;
}

export function assertCanSetActionItemAssignee(
  actor: { role: TeamRole; userId: string },
  targetAssigneeUserId: string | null,
): void {
  if (!canSetActionItemAssignee(actor, targetAssigneeUserId)) {
    throw new ForbiddenError('Members can only assign action items to themselves');
  }
}

// Conversion: Owner converts any approved item; Member only if unassigned or assigned to self (§5.1)
export function canConvertActionItem(
  actor: { role: TeamRole; userId: string },
  item: { assignedUserId: string | null },
  requestedAssigneeUserId?: string,
): boolean {
  if (actor.role === 'owner') {
    return true;
  }
  if (item.assignedUserId !== null && item.assignedUserId !== actor.userId) {
    return false;
  }
  if (requestedAssigneeUserId !== undefined && requestedAssigneeUserId !== actor.userId) {
    return false;
  }
  return true;
}

export function assertCanConvertActionItem(
  actor: { role: TeamRole; userId: string },
  item: { assignedUserId: string | null },
  requestedAssigneeUserId?: string,
): void {
  if (actor.role === 'owner') {
    return;
  }
  if (item.assignedUserId !== null && item.assignedUserId !== actor.userId) {
    throw new ForbiddenError(
      'Members can only convert action items assigned to themselves or unassigned',
    );
  }
  if (requestedAssigneeUserId !== undefined && requestedAssigneeUserId !== actor.userId) {
    throw new ForbiddenError(
      'Members can only convert action items into tasks for themselves',
    );
  }
}
