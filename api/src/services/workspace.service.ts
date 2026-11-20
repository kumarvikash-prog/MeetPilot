import { eq, and } from 'drizzle-orm';
import { db, workspaces, workspaceMemberships, users } from '../db/index.js';
import { NotFoundError } from '../utils/errors.js';
import type { CreateWorkspaceInput, RenameWorkspaceInput } from '../validators/workspace.validator.js';

export interface WorkspaceWithRole {
  id: string;
  name: string;
  role: 'owner' | 'member';
  createdAt: Date;
  updatedAt: Date;
}

export interface WorkspaceMemberInfo {
  id: string;
  displayName: string;
  email: string;
  role: 'owner' | 'member';
  joinedAt: Date;
}

export class WorkspaceService {
  static async createWorkspace(userId: string, input: CreateWorkspaceInput): Promise<WorkspaceWithRole> {
    return await db.transaction(async (tx) => {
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

  static async listUserWorkspaces(userId: string): Promise<WorkspaceWithRole[]> {
    const rows = await db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        role: workspaceMemberships.role,
        createdAt: workspaces.createdAt,
        updatedAt: workspaces.updatedAt,
      })
      .from(workspaceMemberships)
      .innerJoin(workspaces, eq(workspaceMemberships.workspaceId, workspaces.id))
      .where(eq(workspaceMemberships.userId, userId));

    return rows.map((r) => ({
      ...r,
      role: r.role as 'owner' | 'member',
    }));
  }

  static async getWorkspaceById(workspaceId: string, userId: string): Promise<WorkspaceWithRole> {
    const [row] = await db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        role: workspaceMemberships.role,
        createdAt: workspaces.createdAt,
        updatedAt: workspaces.updatedAt,
      })
      .from(workspaces)
      .innerJoin(
        workspaceMemberships,
        and(
          eq(workspaceMemberships.workspaceId, workspaces.id),
          eq(workspaceMemberships.userId, userId),
        ),
      )
      .where(eq(workspaces.id, workspaceId))
      .limit(1);

    if (!row) {
      throw new NotFoundError('Workspace not found');
    }

    return {
      ...row,
      role: row.role as 'owner' | 'member',
    };
  }

  static async renameWorkspace(
    workspaceId: string,
    input: RenameWorkspaceInput,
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
      throw new NotFoundError('Workspace not found');
    }

    return updated;
  }

  static async getWorkspaceMembers(workspaceId: string): Promise<WorkspaceMemberInfo[]> {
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
