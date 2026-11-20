import { eq } from 'drizzle-orm';
import { db, workspaces, workspaceMemberships, users } from '../db/index.js';
import { NotFoundError, AlreadyInTeamError } from '../utils/errors.js';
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
}

export const TeamService = WorkspaceService;
