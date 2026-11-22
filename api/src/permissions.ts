import { ForbiddenError } from './utils/errors.js';

export type WorkspaceRole = 'owner' | 'member';
export type TeamRole = WorkspaceRole;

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
  | 'invitations:revoke';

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
};

export function can(role: WorkspaceRole, action: WorkspaceAction): boolean {
  return permissionsMap[action]?.[role] ?? false;
}

export function assertPermission(role: WorkspaceRole, action: WorkspaceAction): void {
  if (!can(role, action)) {
    throw new ForbiddenError(`Insufficient permissions to perform ${action}`);
  }
}
