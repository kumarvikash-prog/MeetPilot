import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { ActionItemService } from '../services/action-item.service.js';
import {
  actionItemIdParamSchema,
  updateActionItemSchema,
  convertActionItemSchema,
} from '../validators/action-item.validator.js';
import { ValidationError } from '../utils/errors.js';

export class ActionItemController {
  static async updateActionItem(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const { id } = actionItemIdParamSchema.parse(req.params);
      const input = updateActionItemSchema.parse(req.body);
      const actionItem = await ActionItemService.updateActionItem(
        req.teamId!,
        req.userId!,
        req.teamRole!,
        id,
        input,
      );
      res.status(200).json({ actionItem });
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }

  static async approveActionItem(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const { id } = actionItemIdParamSchema.parse(req.params);
      const actionItem = await ActionItemService.approveActionItem(
        req.teamId!,
        req.teamRole!,
        id,
      );
      res.status(200).json({ actionItem });
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }

  static async rejectActionItem(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const { id } = actionItemIdParamSchema.parse(req.params);
      const actionItem = await ActionItemService.rejectActionItem(
        req.teamId!,
        req.teamRole!,
        id,
      );
      res.status(200).json({ actionItem });
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }

  static async reopenActionItem(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const { id } = actionItemIdParamSchema.parse(req.params);
      const actionItem = await ActionItemService.reopenActionItem(
        req.teamId!,
        req.teamRole!,
        id,
      );
      res.status(200).json({ actionItem });
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }

  static async convertActionItem(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const { id } = actionItemIdParamSchema.parse(req.params);
      const input = convertActionItemSchema.parse(req.body ?? {});
      const { task, created } = await ActionItemService.convertActionItem(
        req.teamId!,
        req.userId!,
        req.teamRole!,
        id,
        input,
      );
      res.status(created ? 201 : 200).json({ task });
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }
}
