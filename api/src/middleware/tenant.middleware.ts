import type { Request, Response, NextFunction } from 'express';
import { eq, and } from 'drizzle-orm';
import { db, workspaceMemberships } from '../db/index.js';
import { UnauthenticatedError, NotFoundError, ForbiddenError, ValidationError } from '../utils/errors.js';
import { assertPermission, type WorkspaceAction } from '../permissions.js';

export async function requireWorkspaceMember(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  if (!req.userId) {
    return next(new UnauthenticatedError());
  }

  const { workspaceId } = req.params;
  if (!workspaceId) {
    return next(new ValidationError('Workspace ID parameter is required'));
  }

  try {
    const [membership] = await db
      .select({
        id: workspaceMemberships.id,
        role: workspaceMemberships.role,
      })
      .from(workspaceMemberships)
      .where(
        and(
          eq(workspaceMemberships.workspaceId, workspaceId),
          eq(workspaceMemberships.userId, req.userId),
        ),
      )
      .limit(1);

    // Non-members receive 404 to avoid leaking workspace existence (Decision D2)
    if (!membership) {
      return next(new NotFoundError('Workspace not found'));
    }

    req.workspaceId = workspaceId;
    req.workspaceRole = membership.role as 'owner' | 'member';
    next();
  } catch (err) {
    next(err);
  }
}

export function requirePermission(action: WorkspaceAction) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.workspaceRole) {
      return next(new ForbiddenError('Workspace membership required'));
    }

    try {
      assertPermission(req.workspaceRole, action);
      next();
    } catch (err) {
      next(err);
    }
  };
}

export const requireWorkspaceOwner = requirePermission('workspace:rename');
