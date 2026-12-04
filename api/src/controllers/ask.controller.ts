import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { askService } from '../services/ask.service.js';
import { askQuestionSchema } from '../validators/ask.validator.js';
import { ValidationError } from '../utils/errors.js';

export class AskController {
  static async askQuestion(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = askQuestionSchema.parse(req.body);
      const result = await askService.ask(req.teamId!, req.userId!, req.teamRole!, input);
      res.status(200).json(result);
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }
}
