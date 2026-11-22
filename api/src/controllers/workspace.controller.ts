import type { Request, Response, NextFunction } from 'express';
import { WorkspaceService } from '../services/workspace.service.js';
import {
  createTeamSchema,
  renameTeamSchema,
  deleteTeamSchema,
  transferOwnershipSchema,
} from '../validators/workspace.validator.js';
import { UnauthenticatedError, ValidationError } from '../utils/errors.js';
import { ZodError } from 'zod';

export class WorkspaceController {
  static async createTeam(req: Request, res: Response, next: NextFunction): Promise<void> {
    if (!req.userId) {
      return next(new UnauthenticatedError());
    }

    try {
      const input = createTeamSchema.parse(req.body);
      const team = await WorkspaceService.createTeam(req.userId, input);
      res.status(201).json({ team, workspace: team });
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }

  static async getTeam(req: Request, res: Response, next: NextFunction): Promise<void> {
    const teamId = req.teamId;
    const role = req.teamRole;
    if (!teamId || !role) {
      return next(new UnauthenticatedError());
    }

    try {
      const team = await WorkspaceService.getTeam(teamId, role);
      res.status(200).json({ team, workspace: team });
    } catch (err) {
      next(err);
    }
  }

  static async renameTeam(req: Request, res: Response, next: NextFunction): Promise<void> {
    const teamId = req.teamId;
    if (!teamId) {
      return next(new UnauthenticatedError());
    }

    try {
      const input = renameTeamSchema.parse(req.body);
      const team = await WorkspaceService.renameTeam(teamId, input);
      res.status(200).json({ team, workspace: team });
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }

  static async getMembers(req: Request, res: Response, next: NextFunction): Promise<void> {
    const teamId = req.teamId;
    if (!teamId) {
      return next(new UnauthenticatedError());
    }

    try {
      const members = await WorkspaceService.getTeamMembers(teamId);
      res.status(200).json({ members });
    } catch (err) {
      next(err);
    }
  }

  static async deleteTeam(req: Request, res: Response, next: NextFunction): Promise<void> {
    const teamId = req.teamId;
    const userId = req.userId;
    if (!teamId || !userId) {
      return next(new UnauthenticatedError());
    }

    try {
      const input = deleteTeamSchema.parse(req.body);
      await WorkspaceService.deleteTeam(teamId, userId, input.confirmName);
      res.status(200).json({ status: 'ok', message: 'Team deleted successfully' });
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }

  static async transferOwnership(req: Request, res: Response, next: NextFunction): Promise<void> {
    const teamId = req.teamId;
    const userId = req.userId;
    if (!teamId || !userId) {
      return next(new UnauthenticatedError());
    }

    try {
      const input = transferOwnershipSchema.parse(req.body);
      await WorkspaceService.transferOwnership(teamId, userId, input.newOwnerUserId);
      res.status(200).json({ status: 'ok', message: 'Ownership transferred successfully' });
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }
}

export const TeamController = WorkspaceController;
