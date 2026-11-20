import crypto from 'node:crypto';
import { eq, and, isNull, gt, desc } from 'drizzle-orm';
import { db, workspaceInvitations, workspaceMemberships, workspaces, users } from '../db/index.js';
import { config } from '../config.js';
import { NotFoundError, ValidationError, AlreadyInTeamError } from '../utils/errors.js';

export interface CreatedInvitation {
  id: string;
  invitationUrl: string;
  expiresAt: Date;
}

export interface InvitationMetadata {
  id: string;
  expiresAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
  invitedBy?: {
    id: string;
    email: string;
    displayName: string;
  };
  isAccepted: boolean;
  isRevoked: boolean;
  isExpired: boolean;
}

export interface AcceptedInvitationResult {
  team: {
    id: string;
    name: string;
    role: 'member';
  };
  workspace: {
    id: string;
    name: string;
    role: 'member';
  };
}

export class InvitationService {
  static hashToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }

  static async createInvitation(
    workspaceId: string,
    invitedByUserId: string,
  ): Promise<CreatedInvitation> {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    // 48 hours validity per Decision D6
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

    const [invitation] = await db
      .insert(workspaceInvitations)
      .values({
        workspaceId,
        tokenHash,
        invitedByUserId,
        expiresAt,
      })
      .returning({
        id: workspaceInvitations.id,
        expiresAt: workspaceInvitations.expiresAt,
      });

    const invitationUrl = `${config.APP_BASE_URL}/invite/${rawToken}`;

    return {
      id: invitation.id,
      invitationUrl,
      expiresAt: invitation.expiresAt,
    };
  }

  static async listInvitations(workspaceId: string): Promise<InvitationMetadata[]> {
    const rows = await db
      .select({
        id: workspaceInvitations.id,
        expiresAt: workspaceInvitations.expiresAt,
        acceptedAt: workspaceInvitations.acceptedAt,
        revokedAt: workspaceInvitations.revokedAt,
        createdAt: workspaceInvitations.createdAt,
        invitedByUserId: users.id,
        invitedByEmail: users.email,
        invitedByName: users.displayName,
      })
      .from(workspaceInvitations)
      .leftJoin(users, eq(workspaceInvitations.invitedByUserId, users.id))
      .where(eq(workspaceInvitations.workspaceId, workspaceId))
      .orderBy(desc(workspaceInvitations.createdAt));

    const now = new Date();
    return rows.map((r) => ({
      id: r.id,
      expiresAt: r.expiresAt,
      acceptedAt: r.acceptedAt,
      revokedAt: r.revokedAt,
      createdAt: r.createdAt,
      invitedBy: r.invitedByUserId
        ? {
            id: r.invitedByUserId,
            email: r.invitedByEmail ?? '',
            displayName: r.invitedByName ?? '',
          }
        : undefined,
      isAccepted: !!r.acceptedAt,
      isRevoked: !!r.revokedAt,
      isExpired: r.expiresAt <= now,
    }));
  }

  static async revokeInvitation(workspaceId: string, invitationId: string): Promise<void> {
    const [revoked] = await db
      .update(workspaceInvitations)
      .set({
        revokedAt: new Date(),
      })
      .where(
        and(
          eq(workspaceInvitations.id, invitationId),
          eq(workspaceInvitations.workspaceId, workspaceId),
          isNull(workspaceInvitations.revokedAt),
          isNull(workspaceInvitations.acceptedAt),
        ),
      )
      .returning({ id: workspaceInvitations.id });

    if (!revoked) {
      const [existing] = await db
        .select()
        .from(workspaceInvitations)
        .where(
          and(
            eq(workspaceInvitations.id, invitationId),
            eq(workspaceInvitations.workspaceId, workspaceId),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new NotFoundError('Invitation not found');
      }
      if (existing.acceptedAt) {
        throw new ValidationError('Cannot revoke an already accepted invitation');
      }
      // If already revoked, idempotent success
    }
  }

  static async acceptInvitation(userId: string, rawToken: string): Promise<AcceptedInvitationResult> {
    const tokenHash = this.hashToken(rawToken);
    const now = new Date();

    return await db.transaction(async (tx) => {
      // D30: Accept an invite only when you have no team
      const [existingMembership] = await tx
        .select({ id: workspaceMemberships.id })
        .from(workspaceMemberships)
        .where(eq(workspaceMemberships.userId, userId))
        .limit(1);

      if (existingMembership) {
        throw new AlreadyInTeamError();
      }

      // 1. Atomic conditional update to claim invitation; guarantees single-use across concurrent requests
      const [claimed] = await tx
        .update(workspaceInvitations)
        .set({
          acceptedAt: now,
          acceptedByUserId: userId,
        })
        .where(
          and(
            eq(workspaceInvitations.tokenHash, tokenHash),
            isNull(workspaceInvitations.acceptedAt),
            isNull(workspaceInvitations.revokedAt),
            gt(workspaceInvitations.expiresAt, now),
          ),
        )
        .returning();

      if (claimed) {
        // 2. Add user as member
        await tx.insert(workspaceMemberships).values({
          workspaceId: claimed.workspaceId,
          userId,
          role: 'member',
        });

        // 3. Retrieve workspace details
        const [workspace] = await tx
          .select({ id: workspaces.id, name: workspaces.name })
          .from(workspaces)
          .where(eq(workspaces.id, claimed.workspaceId))
          .limit(1);

        return {
          team: {
            id: workspace.id,
            name: workspace.name,
            role: 'member',
          },
          workspace: {
            id: workspace.id,
            name: workspace.name,
            role: 'member',
          },
        };
      }

      // 4. If claim returned 0 rows, inspect the invitation to determine the exact failure reason
      const [inv] = await tx
        .select()
        .from(workspaceInvitations)
        .where(eq(workspaceInvitations.tokenHash, tokenHash))
        .limit(1);

      if (!inv) {
        throw new NotFoundError('Invalid invitation link');
      }
      if (inv.revokedAt) {
        throw new ValidationError('This invitation has been revoked');
      }
      if (inv.acceptedAt) {
        throw new ValidationError('This invitation has already been accepted');
      }
      if (inv.expiresAt <= now) {
        throw new ValidationError('This invitation has expired');
      }

      throw new ValidationError('Invitation could not be accepted');
    });
  }
}
