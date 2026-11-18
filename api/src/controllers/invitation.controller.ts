import type { Request, Response, NextFunction } from 'express';
import { InvitationService } from '../services/invitation.service.js';
import { acceptInvitationSchema } from '../validators/workspace.validator.js';
import { UnauthenticatedError, ValidationError } from '../utils/errors.js';
import { ZodError } from 'zod';

export class InvitationController {
  static async createInvitation(req: Request, res: Response, next: NextFunction): Promise<void> {
    if (!req.userId || !req.workspaceId) {
      return next(new UnauthenticatedError());
    }

    try {
      const invitation = await InvitationService.createInvitation(req.workspaceId, req.userId);
      res.status(201).json({ invitation });
    } catch (err) {
      next(err);
    }
  }

  static async listInvitations(req: Request, res: Response, next: NextFunction): Promise<void> {
    if (!req.workspaceId) {
      return next(new UnauthenticatedError());
    }

    try {
      const invitations = await InvitationService.listInvitations(req.workspaceId);
      res.status(200).json({ invitations });
    } catch (err) {
      next(err);
    }
  }

  static async revokeInvitation(req: Request, res: Response, next: NextFunction): Promise<void> {
    const { id } = req.params;
    if (!req.workspaceId) {
      return next(new UnauthenticatedError());
    }
    if (!id) {
      return next(new ValidationError('Invitation ID parameter is required'));
    }

    try {
      await InvitationService.revokeInvitation(req.workspaceId, id);
      res.status(200).json({ status: 'ok' });
    } catch (err) {
      next(err);
    }
  }

  static async acceptInvitation(req: Request, res: Response, next: NextFunction): Promise<void> {
    if (!req.userId) {
      return next(new UnauthenticatedError());
    }

    try {
      const input = acceptInvitationSchema.parse(req.body);
      const result = await InvitationService.acceptInvitation(req.userId, input.token);
      res.status(200).json(result);
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }
}
