import type { Request, Response, NextFunction } from 'express';
import { z, ZodError } from 'zod';
import { OverviewService } from '../services/overview.service.js';
import { dueDateSchema } from '../validators/task.validator.js';
import { ValidationError } from '../utils/errors.js';

const overviewQuerySchema = z
  .object({
    today: dueDateSchema.optional(),
  })
  .strict();

export class OverviewController {
  static async getOverview(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = overviewQuerySchema.parse(req.query);
      const todayDateStr = parsed.today ?? new Date().toISOString().slice(0, 10);

      const overview = await OverviewService.getOverview(
        req.teamId!,
        req.userId!,
        req.teamRole!,
        todayDateStr,
      );

      res.status(200).json(overview);
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }
}
