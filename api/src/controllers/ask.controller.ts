import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { askService } from '../services/ask.service.js';
import {
  askHistoryIdParamSchema,
  askQuestionSchema,
  listAskHistoryQuerySchema,
} from '../validators/ask.validator.js';
import { ValidationError } from '../utils/errors.js';

function handleControllerError(err: unknown, next: NextFunction): void {
  if (err instanceof ZodError) {
    return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
  }
  next(err);
}

export class AskController {
  static async askQuestion(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = askQuestionSchema.parse(req.body);
      const result = await askService.ask(req.teamId!, req.userId!, req.teamRole!, input);
      res.status(200).json(result);
    } catch (err) {
      handleControllerError(err, next);
    }
  }

  static async listHistory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = listAskHistoryQuerySchema.parse(req.query);
      const result = await askService.listHistory(
        req.teamId!,
        req.userId!,
        req.teamRole!,
        query,
      );
      res.status(200).json({
        entries: result.entries,
        total: result.total,
        limit: query.limit,
        offset: query.offset,
      });
    } catch (err) {
      handleControllerError(err, next);
    }
  }

  static async getHistoryEntry(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = askHistoryIdParamSchema.parse(req.params);
      const entry = await askService.getHistoryById(
        req.teamId!,
        req.userId!,
        req.teamRole!,
        id,
      );
      res.status(200).json({ entry });
    } catch (err) {
      handleControllerError(err, next);
    }
  }

  static async deleteHistoryEntry(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = askHistoryIdParamSchema.parse(req.params);
      await askService.deleteHistoryById(req.teamId!, req.userId!, req.teamRole!, id);
      res.status(200).json({ status: 'ok', id });
    } catch (err) {
      handleControllerError(err, next);
    }
  }
}
