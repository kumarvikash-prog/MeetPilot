import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireWorkspaceMember, requirePermission } from '../middleware/tenant.middleware.js';
import { WorkspaceController } from '../controllers/workspace.controller.js';
import { InvitationController } from '../controllers/invitation.controller.js';

export const workspaceRouter = Router();
export const invitationRouter = Router();

// Workspaces collection
workspaceRouter.post('/', requireAuth, WorkspaceController.createWorkspace);
workspaceRouter.get('/', requireAuth, WorkspaceController.listWorkspaces);

// Single Workspace
workspaceRouter.get(
  '/:workspaceId',
  requireAuth,
  requireWorkspaceMember,
  WorkspaceController.getWorkspace,
);
workspaceRouter.patch(
  '/:workspaceId',
  requireAuth,
  requireWorkspaceMember,
  requirePermission('workspace:rename'),
  WorkspaceController.renameWorkspace,
);

// Workspace Members
workspaceRouter.get(
  '/:workspaceId/members',
  requireAuth,
  requireWorkspaceMember,
  requirePermission('members:view'),
  WorkspaceController.getMembers,
);

// Workspace Invitations (Owner Only)
workspaceRouter.post(
  '/:workspaceId/invitations',
  requireAuth,
  requireWorkspaceMember,
  requirePermission('invitations:create'),
  InvitationController.createInvitation,
);
workspaceRouter.get(
  '/:workspaceId/invitations',
  requireAuth,
  requireWorkspaceMember,
  requirePermission('invitations:list'),
  InvitationController.listInvitations,
);
workspaceRouter.delete(
  '/:workspaceId/invitations/:id',
  requireAuth,
  requireWorkspaceMember,
  requirePermission('invitations:revoke'),
  InvitationController.revokeInvitation,
);

// Accept invitation (Any Authenticated User)
invitationRouter.post('/accept', requireAuth, InvitationController.acceptInvitation);
