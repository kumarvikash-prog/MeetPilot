import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { InvitationController } from '../controllers/invitation.controller.js';

export const invitationRouter = Router();

// Accept invitation (Any Authenticated User)
invitationRouter.post('/accept', requireAuth, InvitationController.acceptInvitation);
