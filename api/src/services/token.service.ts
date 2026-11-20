import crypto from 'crypto';
import type { Response, CookieOptions } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import { refreshTokens } from '../db/schema.js';
import { config } from '../config.js';
import { TokenExpiredError, UnauthenticatedError } from '../utils/errors.js';

export const REFRESH_COOKIE_NAME = 'refreshToken';

export const REFRESH_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: config.NODE_ENV === 'production',
  sameSite: config.NODE_ENV === 'production' ? 'none' : 'lax',
  path: '/api/v1/auth',
  maxAge: config.REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000,
};

type DbClient = Pick<typeof db, 'insert'>;

export class TokenService {
  static hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  static generateRawToken(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  static async createRefreshToken(userId: string, tx: DbClient = db): Promise<string> {
    const rawToken = this.generateRawToken();
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + config.REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);

    await tx.insert(refreshTokens).values({
      userId,
      tokenHash,
      expiresAt,
    });

    return rawToken;
  }

  static async verifyRefreshToken(rawToken: string): Promise<{ userId: string; id: string }> {
    const tokenHash = this.hashToken(rawToken);

    const [record] = await db
      .select({
        id: refreshTokens.id,
        userId: refreshTokens.userId,
        expiresAt: refreshTokens.expiresAt,
      })
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);

    if (!record) {
      throw new UnauthenticatedError('Invalid refresh token');
    }

    if (record.expiresAt.getTime() <= Date.now()) {
      await db.delete(refreshTokens).where(eq(refreshTokens.id, record.id));
      throw new TokenExpiredError('Refresh token has expired');
    }

    return { userId: record.userId, id: record.id };
  }

  static async deleteRefreshToken(rawToken: string): Promise<void> {
    const tokenHash = this.hashToken(rawToken);
    await db.delete(refreshTokens).where(eq(refreshTokens.tokenHash, tokenHash));
  }

  static async revokeAllUserRefreshTokens(userId: string): Promise<number> {
    const deleted = await db
      .delete(refreshTokens)
      .where(eq(refreshTokens.userId, userId))
      .returning({ id: refreshTokens.id });
    return deleted.length;
  }

  static setRefreshCookie(res: Response, token: string): void {
    res.cookie(REFRESH_COOKIE_NAME, token, REFRESH_COOKIE_OPTIONS);
  }

  static clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE_NAME, {
      ...REFRESH_COOKIE_OPTIONS,
      maxAge: 0,
    });
  }
}
