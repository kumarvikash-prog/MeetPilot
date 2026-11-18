import type { Request, Response, NextFunction } from 'express';
import { WorkspaceService } from '../services/workspace.service.js';
import { createWorkspaceSchema, renameWorkspaceSchema } from '../validators/workspace.validator.js';
import { UnauthenticatedError, ValidationError } from '../utils/errors.js';
import { ZodError } from 'zod';

export class WorkspaceController {
  static async createWorkspace(req: Request, res: Response, next: NextFunction): Promise<void> {
    if (!req.userId) {
      return next(new UnauthenticatedError());
    }

    try {
      const input = createWorkspaceSchema.parse(req.body);
      const workspace = await WorkspaceService.createWorkspace(req.userId, input);
      res.status(201).json({ workspace });
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }

  static async listWorkspaces(req: Request, res: Response, next: NextFunction): Promise<void> {
    if (!req.userId) {
      return next(new UnauthenticatedError());
    }

    try {
      const workspaces = await WorkspaceService.listUserWorkspaces(req.userId);
      res.status(200).json({ workspaces });
    } catch (err) {
      next(err);
    }
  }

  static async getWorkspace(req: Request, res: Response, next: NextFunction): Promise<void> {
    if (!req.userId || !req.workspaceId) {
      return next(new UnauthenticatedError());
    }

    try {
      const workspace = await WorkspaceService.getWorkspaceById(req.workspaceId, req.userId);
      res.status(200).json({ workspace });
    } catch (err) {
      next(err);
    }
  }

  static async renameWorkspace(req: Request, res: Response, next: NextFunction): Promise<void> {
    if (!req.workspaceId) {
      return next(new UnauthenticatedError());
    }

    try {
      const input = renameWorkspaceSchema.parse(req.body);
      const workspace = await WorkspaceService.renameWorkspace(req.workspaceId, input);
      res.status(200).json({ workspace });
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }

  static async getMembers(req: Request, res: Response, next: NextFunction): Promise<void> {
    if (!req.workspaceId) {
      return next(new UnauthenticatedError());
    }

    try {
      const members = await WorkspaceService.getWorkspaceMembers(req.workspaceId);
      res.status(200).json({ members });
    } catch (err) {
      next(err);
    }
  }
}
