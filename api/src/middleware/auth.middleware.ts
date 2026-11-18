import type { Request, Response, NextFunction } from 'express';
import { JwtService } from '../services/jwt.service.js';
import { UnauthenticatedError } from '../utils/errors.js';

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return next(new UnauthenticatedError('Missing Authorization header'));
  }

  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) {
    return next(new UnauthenticatedError('Malformed Authorization header'));
  }

  const token = match[1].trim();

  try {
    const payload = await JwtService.verifyAccessToken(token);
    // Enforce D3: only store authenticated user ID in request context
    req.userId = payload.userId;
    next();
  } catch (err: unknown) {
    next(err);
  }
}
