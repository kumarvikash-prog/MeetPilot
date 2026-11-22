import { and, eq, sql } from 'drizzle-orm';
import {
  db,
  workspaces,
  workspaceMemberships,
  workspaceInvitations,
  askHistory,
  meetings,
  tasks,
  users,
} from '../db/index.js';
import {
  NotFoundError,
  AlreadyInTeamError,
  ForbiddenError,
  TeamNotEmptyError,
  ConfirmationMismatchError,
  ValidationError,
} from '../utils/errors.js';
import type {
  CreateTeamInput,
  RenameTeamInput,
} from '../validators/workspace.validator.js';

export interface WorkspaceWithRole {
  id: string;
  name: string;
  role: 'owner' | 'member';
  createdAt: Date;
  updatedAt: Date;
}

export type TeamWithRole = WorkspaceWithRole;

export interface WorkspaceMemberInfo {
  id: string;
  displayName: string;
  email: string;
  role: 'owner' | 'member';
  joinedAt: Date;
}

export type TeamMemberInfo = WorkspaceMemberInfo;

export class WorkspaceService {
  static async createTeam(userId: string, input: CreateTeamInput): Promise<TeamWithRole> {
    return await db.transaction(async (tx) => {
      // D30: A user cannot create a team if they already belong to one
      const [existing] = await tx
        .select({ id: workspaceMemberships.id })
        .from(workspaceMemberships)
        .where(eq(workspaceMemberships.userId, userId))
        .limit(1);

      if (existing) {
        throw new AlreadyInTeamError();
      }

      const [newWorkspace] = await tx
        .insert(workspaces)
        .values({
          name: input.name,
        })
        .returning();

      await tx.insert(workspaceMemberships).values({
        workspaceId: newWorkspace.id,
        userId,
        role: 'owner',
      });

      return {
        id: newWorkspace.id,
        name: newWorkspace.name,
        role: 'owner',
        createdAt: newWorkspace.createdAt,
        updatedAt: newWorkspace.updatedAt,
      };
    });
  }

  static async getTeam(workspaceId: string, role: 'owner' | 'member'): Promise<TeamWithRole> {
    const [workspace] = await db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        createdAt: workspaces.createdAt,
        updatedAt: workspaces.updatedAt,
      })
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId))
      .limit(1);

    if (!workspace) {
      throw new NotFoundError('Team not found');
    }

    return {
      ...workspace,
      role,
    };
  }

  static async renameTeam(
    workspaceId: string,
    input: RenameTeamInput,
  ): Promise<{ id: string; name: string; updatedAt: Date }> {
    const [updated] = await db
      .update(workspaces)
      .set({
        name: input.name,
        updatedAt: new Date(),
      })
      .where(eq(workspaces.id, workspaceId))
      .returning({
        id: workspaces.id,
        name: workspaces.name,
        updatedAt: workspaces.updatedAt,
      });

    if (!updated) {
      throw new NotFoundError('Team not found');
    }

    return updated;
  }

  static async getTeamMembers(workspaceId: string): Promise<TeamMemberInfo[]> {
    const rows = await db
      .select({
        id: users.id,
        displayName: users.displayName,
        email: users.email,
        role: workspaceMemberships.role,
        joinedAt: workspaceMemberships.joinedAt,
      })
      .from(workspaceMemberships)
      .innerJoin(users, eq(workspaceMemberships.userId, users.id))
      .where(eq(workspaceMemberships.workspaceId, workspaceId));

    return rows.map((r) => ({
      ...r,
      role: r.role as 'owner' | 'member',
    }));
  }

  static async deleteTeam(teamId: string, userId: string, confirmName: string): Promise<void> {
    await db.transaction(async (tx) => {
      // 1. Lock the team row
      const [team] = await tx
        .select({
          id: workspaces.id,
          name: workspaces.name,
        })
        .from(workspaces)
        .where(eq(workspaces.id, teamId))
        .for('update');

      if (!team) {
        throw new NotFoundError('Team not found');
      }

      // 2. Verify caller is owner
      const [callerMembership] = await tx
        .select({
          role: workspaceMemberships.role,
        })
        .from(workspaceMemberships)
        .where(
          and(
            eq(workspaceMemberships.workspaceId, teamId),
            eq(workspaceMemberships.userId, userId),
          ),
        )
        .limit(1);

      if (!callerMembership || callerMembership.role !== 'owner') {
        throw new ForbiddenError('Only the team owner can delete the team');
      }

      // 3. Verify typed name confirmation
      if (confirmName.trim() !== team.name.trim()) {
        throw new ConfirmationMismatchError(
          `Confirmation name "${confirmName}" does not match team name "${team.name}"`,
        );
      }

      // 4. Verify team is empty: exactly 1 member, 0 meetings, 0 tasks
      const [memberCountRes] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(workspaceMemberships)
        .where(eq(workspaceMemberships.workspaceId, teamId));

      if ((memberCountRes?.count ?? 0) > 1) {
        throw new TeamNotEmptyError('Cannot delete a team that has other members');
      }

      const [meetingCountRes] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(meetings)
        .where(eq(meetings.workspaceId, teamId));

      if ((meetingCountRes?.count ?? 0) > 0) {
        throw new TeamNotEmptyError('Cannot delete a team that contains meetings');
      }

      const [taskCountRes] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(tasks)
        .where(eq(tasks.workspaceId, teamId));

      if ((taskCountRes?.count ?? 0) > 0) {
        throw new TeamNotEmptyError('Cannot delete a team that contains tasks');
      }

      // 5. Delete empty team rows in order (D30)
      await tx.delete(workspaceInvitations).where(eq(workspaceInvitations.workspaceId, teamId));
      await tx.delete(askHistory).where(eq(askHistory.workspaceId, teamId));
      await tx.delete(workspaceMemberships).where(eq(workspaceMemberships.workspaceId, teamId));
      await tx.delete(workspaces).where(eq(workspaces.id, teamId));
    });
  }

  static async transferOwnership(
    teamId: string,
    currentOwnerId: string,
    newOwnerUserId: string,
  ): Promise<void> {
    if (currentOwnerId === newOwnerUserId) {
      throw new ValidationError('Cannot transfer ownership to yourself');
    }

    await db.transaction(async (tx) => {
      // 1. Lock the team row
      const [team] = await tx
        .select({ id: workspaces.id })
        .from(workspaces)
        .where(eq(workspaces.id, teamId))
        .for('update');

      if (!team) {
        throw new NotFoundError('Team not found');
      }

      // 2. Verify current owner is indeed owner
      const [currentOwner] = await tx
        .select({ id: workspaceMemberships.id, role: workspaceMemberships.role })
        .from(workspaceMemberships)
        .where(
          and(
            eq(workspaceMemberships.workspaceId, teamId),
            eq(workspaceMemberships.userId, currentOwnerId),
          ),
        )
        .limit(1);

      if (!currentOwner || currentOwner.role !== 'owner') {
        throw new ForbiddenError('Only the team owner can transfer ownership');
      }

      // 3. Verify target is a member of the same team
      const [targetMember] = await tx
        .select({ id: workspaceMemberships.id, role: workspaceMemberships.role })
        .from(workspaceMemberships)
        .where(
          and(
            eq(workspaceMemberships.workspaceId, teamId),
            eq(workspaceMemberships.userId, newOwnerUserId),
          ),
        )
        .limit(1);

      if (!targetMember) {
        throw new NotFoundError('Target user is not a member of this team');
      }

      // 4. Demote current owner to member first (respecting the single owner index)
      await tx
        .update(workspaceMemberships)
        .set({ role: 'member' })
        .where(
          and(
            eq(workspaceMemberships.workspaceId, teamId),
            eq(workspaceMemberships.userId, currentOwnerId),
          ),
        );

      // 5. Promote target member to owner
      await tx
        .update(workspaceMemberships)
        .set({ role: 'owner' })
        .where(
          and(
            eq(workspaceMemberships.workspaceId, teamId),
            eq(workspaceMemberships.userId, newOwnerUserId),
          ),
        );
    });
  }
}

export const TeamService = WorkspaceService;
