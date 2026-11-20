import type { Request, Response, NextFunction } from 'express';
import { AuthService } from '../services/auth.service.js';
import { TokenService, REFRESH_COOKIE_NAME } from '../services/token.service.js';
import { registerSchema, loginSchema } from '../validators/auth.validator.js';
import { UnauthenticatedError, ValidationError } from '../utils/errors.js';

export class AuthController {
  static async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        const message = parsed.error.errors.map((e) => e.message).join('; ');
        throw new ValidationError(message);
      }

      const { accessToken, refreshToken, user } = await AuthService.register(parsed.data);
      TokenService.setRefreshCookie(res, refreshToken);

      res.status(201).json({
        accessToken,
        user,
      });
    } catch (err: unknown) {
      next(err);
    }
  }

  static async login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        const message = parsed.error.errors.map((e) => e.message).join('; ');
        throw new ValidationError(message);
      }

      const { accessToken, refreshToken, user } = await AuthService.login(parsed.data);
      TokenService.setRefreshCookie(res, refreshToken);

      res.status(200).json({
        accessToken,
        user,
      });
    } catch (err: unknown) {
      next(err);
    }
  }

  static async refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
      if (!rawRefreshToken || typeof rawRefreshToken !== 'string') {
        throw new UnauthenticatedError('Missing refresh token cookie');
      }

      const { accessToken } = await AuthService.refresh(rawRefreshToken);
      res.status(200).json({ accessToken });
    } catch (err: unknown) {
      next(err);
    }
  }

  static async logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
      await AuthService.logout(rawRefreshToken);
      TokenService.clearRefreshCookie(res);

      res.status(200).json({ status: 'ok' });
    } catch (err: unknown) {
      next(err);
    }
  }

  static async me(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.userId) {
        throw new UnauthenticatedError('User ID not established in request');
      }

      const user = await AuthService.me(req.userId);
      res.status(200).json({ user });
    } catch (err: unknown) {
      next(err);
    }
  }
}
