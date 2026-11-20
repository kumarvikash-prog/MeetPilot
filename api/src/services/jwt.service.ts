import { SignJWT, jwtVerify, errors } from 'jose';
import { config } from '../config.js';
import { TokenExpiredError, UnauthenticatedError } from '../utils/errors.js';

const JWT_ISSUER = 'meetpilot';
const JWT_AUDIENCE = 'meetpilot-web';

export interface TokenPayload {
  userId: string;
}

export class JwtService {
  private static getSecretKey(): Uint8Array {
    return new TextEncoder().encode(config.JWT_SECRET);
  }

  static async signAccessToken(userId: string): Promise<string> {
    const secretKey = this.getSecretKey();
    return new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuedAt()
      .setIssuer(JWT_ISSUER)
      .setAudience(JWT_AUDIENCE)
      .setExpirationTime(`${config.JWT_ACCESS_TTL_MINUTES}m`)
      .sign(secretKey);
  }

  static async verifyAccessToken(token: string): Promise<TokenPayload> {
    const secretKey = this.getSecretKey();
    try {
      const { payload } = await jwtVerify(token, secretKey, {
        algorithms: ['HS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });

      if (!payload.sub || typeof payload.sub !== 'string') {
        throw new UnauthenticatedError('Token missing valid subject');
      }

      return { userId: payload.sub };
    } catch (err: unknown) {
      if (err instanceof errors.JWTExpired) {
        throw new TokenExpiredError();
      }
      if (err instanceof UnauthenticatedError) {
        throw err;
      }
      throw new UnauthenticatedError('Invalid access token');
    }
  }
}
