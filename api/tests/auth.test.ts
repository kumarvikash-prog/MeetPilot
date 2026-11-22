import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import crypto from 'crypto';
import { SignJWT } from 'jose';
import { eq, like } from 'drizzle-orm';
import app from '../src/index.js';
import { config } from '../src/config.js';
import { db } from '../src/db/index.js';
import { users, refreshTokens } from '../src/db/schema.js';
import { TokenService } from '../src/services/token.service.js';

describe('Authentication Backend (Step 2, Order 1)', () => {
  const TEST_EMAIL_PREFIX = 'test-auth-' + crypto.randomUUID().slice(0, 8);
  const createdUserIds: string[] = [];

  const createTestEmail = (label: string) => `${TEST_EMAIL_PREFIX}-${label}@example.test`;
  const defaultPassword = 'StrongPassword123!';
  const defaultDisplayName = 'Test User';

  afterAll(async () => {
    // Clean up only our test records (D25)
    await db.delete(users).where(like(users.email, `${TEST_EMAIL_PREFIX}%`));
  });

  // -------------------------------------------------------------------------
  // 1. Registration
  // -------------------------------------------------------------------------
  describe('POST /api/v1/auth/register', () => {
    it('successfully registers a user, returns access token + user, and sets secure cookie', async () => {
      const email = createTestEmail('reg-success');

      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email,
          password: defaultPassword,
          displayName: defaultDisplayName,
        });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('accessToken');
      expect(res.body).toHaveProperty('user');
      expect(res.body.user).toMatchObject({
        email,
        displayName: defaultDisplayName,
      });
      expect(res.body.user).toHaveProperty('id');
      expect(res.body.user).toHaveProperty('createdAt');

      // Security check: Never leak password hash in API response
      expect(res.body.user).not.toHaveProperty('passwordHash');
      expect(res.body.user).not.toHaveProperty('password');

      createdUserIds.push(res.body.user.id);

      // Verify secure refresh cookie flags
      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
      const refreshCookie = (cookies as string[]).find((c) => c.startsWith('refreshToken='));
      expect(refreshCookie).toBeDefined();
      expect(refreshCookie).toContain('HttpOnly');
      expect(refreshCookie).toContain('Secure');
      expect(refreshCookie).toContain('SameSite=Strict');
      expect(refreshCookie).toContain('Path=/api/v1/auth');
    });

    it('stores password as Argon2id hash and never as plaintext', async () => {
      const email = createTestEmail('reg-hash');

      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email,
          password: defaultPassword,
          displayName: defaultDisplayName,
        });

      expect(res.status).toBe(201);
      createdUserIds.push(res.body.user.id);

      const [storedUser] = await db
        .select()
        .from(users)
        .where(eq(users.id, res.body.user.id))
        .limit(1);

      expect(storedUser).toBeDefined();
      expect(storedUser!.passwordHash).not.toBe(defaultPassword);
      expect(storedUser!.passwordHash).toMatch(/^\$argon2id\$/);
    });

    it('rejects passwords shorter than 8 characters with 400 VALIDATION_ERROR', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: createTestEmail('short-pwd'),
          password: 'short',
          displayName: defaultDisplayName,
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatchObject({
        code: 'VALIDATION_ERROR',
      });
      expect(res.body.error.message).toContain('8 characters');
    });

    it('accepts passwords with exactly 8 characters', async () => {
      const email = createTestEmail('eight-char-pwd');
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email,
          password: '8charPwd',
          displayName: defaultDisplayName,
        });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('accessToken');
      expect(res.body.user).toMatchObject({
        email,
        displayName: defaultDisplayName,
      });
    });

    it('rejects invalid email formats with 400 VALIDATION_ERROR', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: 'not-an-email',
          password: defaultPassword,
          displayName: defaultDisplayName,
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('rejects duplicate email with 409 EMAIL_ALREADY_EXISTS', async () => {
      const email = createTestEmail('dup-email');

      const first = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email,
          password: defaultPassword,
          displayName: defaultDisplayName,
        });
      expect(first.status).toBe(201);
      createdUserIds.push(first.body.user.id);

      const second = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email,
          password: defaultPassword,
          displayName: 'Duplicate Attempt',
        });

      expect(second.status).toBe(409);
      expect(second.body.error).toMatchObject({
        code: 'EMAIL_ALREADY_EXISTS',
      });
    });
  });

  // -------------------------------------------------------------------------
  // 2. Login
  // -------------------------------------------------------------------------
  describe('POST /api/v1/auth/login', () => {
    const loginEmail = createTestEmail('login-test');

    beforeAll(async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: loginEmail,
          password: defaultPassword,
          displayName: 'Login Tester',
        });
      createdUserIds.push(res.body.user.id);
    });

    it('succeeds with correct password, returns accessToken and sets cookie', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: loginEmail,
          password: defaultPassword,
        });

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('accessToken');
      expect(res.body.user).toMatchObject({
        email: loginEmail,
      });

      const cookies = res.headers['set-cookie'];
      expect(cookies).toBeDefined();
      const refreshCookie = (cookies as string[]).find((c) => c.startsWith('refreshToken='));
      expect(refreshCookie).toBeDefined();
    });

    it('normalizes email (case insensitive)', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: loginEmail.toUpperCase(),
          password: defaultPassword,
        });

      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe(loginEmail);
    });

    it('fails with incorrect password using generic 401 UNAUTHENTICATED', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: loginEmail,
          password: 'WrongPassword999!',
        });

      expect(res.status).toBe(401);
      expect(res.body.error).toMatchObject({
        code: 'UNAUTHENTICATED',
        message: 'Invalid email or password',
      });
    });

    it('does not reveal whether email exists on unknown user', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'nonexistent-user-9999@example.test',
          password: defaultPassword,
        });

      expect(res.status).toBe(401);
      expect(res.body.error).toMatchObject({
        code: 'UNAUTHENTICATED',
        message: 'Invalid email or password',
      });
    });
  });

  // -------------------------------------------------------------------------
  // 3. JWT Access Token Security & Validation
  // -------------------------------------------------------------------------
  describe('JWT Access Token Validation', () => {
    let validAccessToken = '';

    beforeAll(async () => {
      const email = createTestEmail('jwt-tests');
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email,
          password: defaultPassword,
          displayName: 'JWT Tester',
        });
      validAccessToken = res.body.accessToken;
      createdUserIds.push(res.body.user.id);
    });

    it('rejects tampered token signature with 401 UNAUTHENTICATED', async () => {
      const parts = validAccessToken.split('.');
      // Tamper signature by swapping character
      const tamperedSignature = parts[2].slice(0, -2) + 'AA';
      const tamperedToken = `${parts[0]}.${parts[1]}.${tamperedSignature}`;

      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${tamperedToken}`);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('rejects alg: none token with 401 UNAUTHENTICATED', async () => {
      // Craft unprotected header alg: none
      const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
      const payload = Buffer.from(JSON.stringify({ sub: 'some-user-id', iss: 'meetpilot', aud: 'meetpilot-web' })).toString('base64url');
      const unsignedToken = `${header}.${payload}.`;

      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${unsignedToken}`);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('rejects token signed with another secret with 401 UNAUTHENTICATED', async () => {
      const otherSecret = new TextEncoder().encode('another-secret-key-that-does-not-match-jwt-secret!!');
      const foreignToken = await new SignJWT({})
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject('some-user-id')
        .setIssuer('meetpilot')
        .setAudience('meetpilot-web')
        .setExpirationTime('15m')
        .sign(otherSecret);

      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${foreignToken}`);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('rejects expired token with 401 TOKEN_EXPIRED', async () => {
      const secret = new TextEncoder().encode(config.JWT_SECRET);
      const expiredToken = await new SignJWT({})
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject('some-user-id')
        .setIssuer('meetpilot')
        .setAudience('meetpilot-web')
        // Expired 5 minutes ago
        .setIssuedAt(Math.floor(Date.now() / 1000) - 600)
        .setExpirationTime(Math.floor(Date.now() / 1000) - 300)
        .sign(secret);

      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${expiredToken}`);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('TOKEN_EXPIRED');
    });

    it('rejects token with wrong issuer with 401 UNAUTHENTICATED', async () => {
      const secret = new TextEncoder().encode(config.JWT_SECRET);
      const wrongIssToken = await new SignJWT({})
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject('some-user-id')
        .setIssuer('foreign-issuer')
        .setAudience('meetpilot-web')
        .setExpirationTime('15m')
        .sign(secret);

      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${wrongIssToken}`);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('rejects token with wrong audience with 401 UNAUTHENTICATED', async () => {
      const secret = new TextEncoder().encode(config.JWT_SECRET);
      const wrongAudToken = await new SignJWT({})
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject('some-user-id')
        .setIssuer('meetpilot')
        .setAudience('wrong-audience')
        .setExpirationTime('15m')
        .sign(secret);

      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${wrongAudToken}`);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('does not trust or set role/workspace claims injected into JWT payload', async () => {
      const secret = new TextEncoder().encode(config.JWT_SECRET);
      const spoofedToken = await new SignJWT({
        role: 'owner',
        workspaceId: 'spoofed-workspace-id',
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(createdUserIds[0])
        .setIssuer('meetpilot')
        .setAudience('meetpilot-web')
        .setExpirationTime('15m')
        .sign(secret);

      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${spoofedToken}`);

      expect(res.status).toBe(200);
      // Confirms the payload claims were ignored; safe user profile returned
      expect(res.body.user).not.toHaveProperty('role');
      expect(res.body.user).not.toHaveProperty('workspaceId');
    });
  });

  // -------------------------------------------------------------------------
  // 4. Refresh Tokens & Cookie Security
  // -------------------------------------------------------------------------
  describe('Refresh Tokens & Cookie Lifecycle', () => {
    let rawRefreshToken = '';
    let userId = '';

    beforeAll(async () => {
      const email = createTestEmail('refresh-tests');
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email,
          password: defaultPassword,
          displayName: 'Refresh Tester',
        });

      userId = res.body.user.id;
      createdUserIds.push(userId);

      const cookies = res.headers['set-cookie'] as string[];
      const refreshCookie = cookies.find((c) => c.startsWith('refreshToken='));
      rawRefreshToken = refreshCookie!.split(';')[0].split('=')[1];
    });

    it('stores refresh token in database only as SHA-256 hash', async () => {
      const expectedHash = crypto.createHash('sha256').update(rawRefreshToken).digest('hex');

      const [storedToken] = await db
        .select()
        .from(refreshTokens)
        .where(eq(refreshTokens.userId, userId))
        .limit(1);

      expect(storedToken).toBeDefined();
      expect(storedToken!.tokenHash).toBe(expectedHash);
      expect(storedToken!.tokenHash).not.toBe(rawRefreshToken);
    });

    it('rejects /refresh if Origin header does not match APP_BASE_URL (D26)', async () => {
      const res = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Origin', 'https://attacker.evil.com')
        .set('Cookie', `refreshToken=${rawRefreshToken}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('succeeds /refresh with valid Origin and refresh cookie, returning new accessToken', async () => {
      const res = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Origin', config.APP_BASE_URL)
        .set('Cookie', `refreshToken=${rawRefreshToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('accessToken');
    });

    it('rejects expired refresh token with 401 TOKEN_EXPIRED and deletes it', async () => {
      // Simulate expired token
      const expiredRawToken = crypto.randomBytes(32).toString('hex');
      const expiredHash = crypto.createHash('sha256').update(expiredRawToken).digest('hex');

      await db.insert(refreshTokens).values({
        userId,
        tokenHash: expiredHash,
        expiresAt: new Date(Date.now() - 10000),
      });

      const res = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Origin', config.APP_BASE_URL)
        .set('Cookie', `refreshToken=${expiredRawToken}`);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('TOKEN_EXPIRED');

      // Verify expired token was cleaned up
      const [record] = await db
        .select()
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, expiredHash));
      expect(record).toBeUndefined();
    });

    it('rejects foreign or deleted refresh token with 401 UNAUTHENTICATED', async () => {
      const fakeToken = crypto.randomBytes(32).toString('hex');

      const res = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Origin', config.APP_BASE_URL)
        .set('Cookie', `refreshToken=${fakeToken}`);

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('rejects /logout if Origin does not match APP_BASE_URL (D26)', async () => {
      const res = await request(app)
        .post('/api/v1/auth/logout')
        .set('Origin', 'https://attacker.evil.com')
        .set('Cookie', `refreshToken=${rawRefreshToken}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('logout deletes refresh token row and clears cookie, preventing future refresh', async () => {
      const res = await request(app)
        .post('/api/v1/auth/logout')
        .set('Origin', config.APP_BASE_URL)
        .set('Cookie', `refreshToken=${rawRefreshToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ status: 'ok' });

      // Verify cookie is cleared
      const cookies = res.headers['set-cookie'] as string[];
      expect(cookies).toBeDefined();
      const clearedCookie = cookies.find((c) => c.startsWith('refreshToken='));
      expect(clearedCookie).toContain('Path=/api/v1/auth');

      // Verify database record was deleted
      const tokenHash = crypto.createHash('sha256').update(rawRefreshToken).digest('hex');
      const [stored] = await db
        .select()
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, tokenHash));
      expect(stored).toBeUndefined();

      // Subsequent refresh must fail with 401 UNAUTHENTICATED
      const refreshAttempt = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Origin', config.APP_BASE_URL)
        .set('Cookie', `refreshToken=${rawRefreshToken}`);

      expect(refreshAttempt.status).toBe(401);
      expect(refreshAttempt.body.error.code).toBe('UNAUTHENTICATED');
    });
  });

  // -------------------------------------------------------------------------
  // 5. Password-change token invalidation service operation (D3)
  // -------------------------------------------------------------------------
  describe('Password-change token invalidation (revokeAllUserRefreshTokens)', () => {
    it('revoking all refresh tokens for a user invalidates all their active tokens', async () => {
      const email = createTestEmail('revocation');
      const regRes = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email,
          password: defaultPassword,
          displayName: 'Revocation Tester',
        });
      const userId = regRes.body.user.id;
      createdUserIds.push(userId);

      // Create two additional refresh tokens for this user
      const token1 = await TokenService.createRefreshToken(userId);
      const token2 = await TokenService.createRefreshToken(userId);

      // Verify token1 works
      const checkBefore = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Origin', config.APP_BASE_URL)
        .set('Cookie', `refreshToken=${token1}`);
      expect(checkBefore.status).toBe(200);

      // Trigger user-wide token revocation (as required on password change)
      const count = await TokenService.revokeAllUserRefreshTokens(userId);
      expect(count).toBeGreaterThanOrEqual(2);

      // Both tokens must now fail on refresh
      const checkAfter1 = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Origin', config.APP_BASE_URL)
        .set('Cookie', `refreshToken=${token1}`);
      expect(checkAfter1.status).toBe(401);

      const checkAfter2 = await request(app)
        .post('/api/v1/auth/refresh')
        .set('Origin', config.APP_BASE_URL)
        .set('Cookie', `refreshToken=${token2}`);
      expect(checkAfter2.status).toBe(401);
    });
  });

  // -------------------------------------------------------------------------
  // 6. Profile / Middleware Endpoint (GET /api/v1/auth/me)
  // -------------------------------------------------------------------------
  describe('GET /api/v1/auth/me', () => {
    let validAccessToken = '';
    let userEmail = '';

    beforeAll(async () => {
      userEmail = createTestEmail('me-test');
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: userEmail,
          password: defaultPassword,
          displayName: 'Me Profile User',
        });
      validAccessToken = res.body.accessToken;
      createdUserIds.push(res.body.user.id);
    });

    it('returns safe user profile with valid Bearer token', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${validAccessToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('user');
      expect(res.body.user).toMatchObject({
        email: userEmail,
        displayName: 'Me Profile User',
      });
      expect(res.body.user).not.toHaveProperty('passwordHash');
    });

    it('rejects request with missing Authorization header with 401 UNAUTHENTICATED', async () => {
      const res = await request(app).get('/api/v1/auth/me');

      expect(res.status).toBe(401);
      expect(res.body.error).toMatchObject({
        code: 'UNAUTHENTICATED',
      });
    });

    it('rejects request with malformed Authorization header with 401 UNAUTHENTICATED', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'InvalidScheme token123');

      expect(res.status).toBe(401);
      expect(res.body.error).toMatchObject({
        code: 'UNAUTHENTICATED',
      });
    });
  });
});
