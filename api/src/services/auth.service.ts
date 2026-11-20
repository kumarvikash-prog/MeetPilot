import { eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import { users, workspaces, workspaceMemberships } from '../db/schema.js';
import { PasswordService } from './password.service.js';
import { JwtService } from './jwt.service.js';
import { TokenService } from './token.service.js';
import { EmailAlreadyExistsError, UnauthenticatedError } from '../utils/errors.js';
import type { RegisterInput, LoginInput } from '../validators/auth.validator.js';

export interface UserResponse {
  id: string;
  email: string;
  displayName: string;
  createdAt: Date;
}

export interface MeResponse {
  user: UserResponse;
  team: { id: string; name: string; createdAt?: Date | string } | null;
  role: 'owner' | 'member' | null;
}

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  user: UserResponse;
}

export class AuthService {
  static async register(input: RegisterInput): Promise<AuthResult> {
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, input.email))
      .limit(1);

    if (existing) {
      throw new EmailAlreadyExistsError();
    }

    const passwordHash = await PasswordService.hash(input.password);

    return await db.transaction(async (tx) => {
      const [newUser] = await tx
        .insert(users)
        .values({
          email: input.email,
          passwordHash,
          displayName: input.displayName,
        })
        .returning({
          id: users.id,
          email: users.email,
          displayName: users.displayName,
          createdAt: users.createdAt,
        });

      if (!newUser) {
        throw new Error('Failed to create user record');
      }

      const refreshToken = await TokenService.createRefreshToken(newUser.id, tx);
      const accessToken = await JwtService.signAccessToken(newUser.id);

      return {
        accessToken,
        refreshToken,
        user: newUser,
      };
    });
  }

  static async login(input: LoginInput): Promise<AuthResult> {
    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        passwordHash: users.passwordHash,
        displayName: users.displayName,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.email, input.email))
      .limit(1);

    // Constant-time protection: run dummy verify on missing email to avoid timing attacks
    if (!user) {
      await PasswordService.verify(
        '$argon2id$v=19$m=65536,t=3,p=4$dummyhashdummyhashdummyhash$dummyhashdummyhashdummyhash',
        input.password,
      );
      throw new UnauthenticatedError('Invalid email or password');
    }

    const isValidPassword = await PasswordService.verify(user.passwordHash, input.password);
    if (!isValidPassword) {
      throw new UnauthenticatedError('Invalid email or password');
    }

    const refreshToken = await TokenService.createRefreshToken(user.id);
    const accessToken = await JwtService.signAccessToken(user.id);

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        createdAt: user.createdAt,
      },
    };
  }

  static async refresh(rawRefreshToken: string): Promise<{ accessToken: string }> {
    const { userId } = await TokenService.verifyRefreshToken(rawRefreshToken);

    const [user] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      await TokenService.deleteRefreshToken(rawRefreshToken);
      throw new UnauthenticatedError('User account not found');
    }

    const accessToken = await JwtService.signAccessToken(user.id);
    return { accessToken };
  }

  static async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (rawRefreshToken) {
      await TokenService.deleteRefreshToken(rawRefreshToken);
    }
  }

  static async me(userId: string): Promise<MeResponse> {
    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new UnauthenticatedError('User not found');
    }

    const [membership] = await db
      .select({
        teamId: workspaces.id,
        teamName: workspaces.name,
        role: workspaceMemberships.role,
        createdAt: workspaces.createdAt,
      })
      .from(workspaceMemberships)
      .innerJoin(workspaces, eq(workspaceMemberships.workspaceId, workspaces.id))
      .where(eq(workspaceMemberships.userId, userId))
      .limit(1);

    return {
      user,
      team: membership
        ? {
            id: membership.teamId,
            name: membership.teamName,
            createdAt: membership.createdAt,
          }
        : null,
      role: membership ? (membership.role as 'owner' | 'member') : null,
    };
  }
}
