import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireTeam, requirePermission } from '../middleware/tenant.middleware.js';
import { TeamController } from '../controllers/workspace.controller.js';
import { InvitationController } from '../controllers/invitation.controller.js';

export const teamRouter = Router();

// Team Management (Step 2R, Phase 2)
teamRouter.post('/', requireAuth, TeamController.createTeam);
teamRouter.get('/', requireAuth, requireTeam, TeamController.getTeam);
teamRouter.patch(
  '/',
  requireAuth,
  requireTeam,
  requirePermission('team:rename'),
  TeamController.renameTeam,
);
teamRouter.delete(
  '/',
  requireAuth,
  requireTeam,
  requirePermission('team:delete'),
  TeamController.deleteTeam,
);
teamRouter.post(
  '/transfer-ownership',
  requireAuth,
  requireTeam,
  requirePermission('team:transfer_ownership'),
  TeamController.transferOwnership,
);

// Members
teamRouter.get(
  '/members',
  requireAuth,
  requireTeam,
  requirePermission('members:view'),
  TeamController.getMembers,
);

// Invitations (Owner Only)
teamRouter.post(
  '/invitations',
  requireAuth,
  requireTeam,
  requirePermission('invitations:create'),
  InvitationController.createInvitation,
);
teamRouter.get(
  '/invitations',
  requireAuth,
  requireTeam,
  requirePermission('invitations:list'),
  InvitationController.listInvitations,
);
teamRouter.delete(
  '/invitations/:id',
  requireAuth,
  requireTeam,
  requirePermission('invitations:revoke'),
  InvitationController.revokeInvitation,
);
teamRouter.post(
  '/invitations/:id/revoke',
  requireAuth,
  requireTeam,
  requirePermission('invitations:revoke'),
  InvitationController.revokeInvitation,
);

// Accept invitation
teamRouter.post(
  '/invitations/accept',
  requireAuth,
  InvitationController.acceptInvitation,
);
teamRouter.post(
  '/invitations/:token/accept',
  requireAuth,
  InvitationController.acceptInvitation,
);
