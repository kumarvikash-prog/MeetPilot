import type { Request, Response, NextFunction } from 'express';
import { InvitationService } from '../services/invitation.service.js';
import { UnauthenticatedError, ValidationError } from '../utils/errors.js';
import { ZodError } from 'zod';

export class InvitationController {
  static async createInvitation(req: Request, res: Response, next: NextFunction): Promise<void> {
    if (!req.userId || !req.teamId) {
      return next(new UnauthenticatedError());
    }

    try {
      const invitation = await InvitationService.createInvitation(req.teamId, req.userId);
      res.status(201).json({ invitation });
    } catch (err) {
      next(err);
    }
  }

  static async listInvitations(req: Request, res: Response, next: NextFunction): Promise<void> {
    if (!req.teamId) {
      return next(new UnauthenticatedError());
    }

    try {
      const invitations = await InvitationService.listInvitations(req.teamId);
      res.status(200).json({ invitations });
    } catch (err) {
      next(err);
    }
  }

  static async revokeInvitation(req: Request, res: Response, next: NextFunction): Promise<void> {
    const { id } = req.params;
    if (!req.teamId) {
      return next(new UnauthenticatedError());
    }
    if (!id) {
      return next(new ValidationError('Invitation ID parameter is required'));
    }

    try {
      await InvitationService.revokeInvitation(req.teamId, id);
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
      const rawToken = req.params.token || req.body?.token;
      if (!rawToken || typeof rawToken !== 'string') {
        throw new ValidationError('Invitation token is required');
      }
      const result = await InvitationService.acceptInvitation(req.userId, {
        token: rawToken.trim(),
        replaceEmptyTeam: req.body?.replaceEmptyTeam,
        confirmName: req.body?.confirmName,
      });
      res.status(200).json(result);
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }
}
