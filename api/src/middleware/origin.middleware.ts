import type { Request, Response, NextFunction } from 'express';
import { config } from '../config.js';
import { ForbiddenError } from '../utils/errors.js';

export function validateOrigin(req: Request, _res: Response, next: NextFunction): void {
  const origin = req.headers.origin;

  // D26: Strict Origin check on cookie-based routes (/refresh and /logout)
  if (!origin || origin !== config.APP_BASE_URL) {
    return next(new ForbiddenError('Invalid request origin'));
  }

  next();
}
