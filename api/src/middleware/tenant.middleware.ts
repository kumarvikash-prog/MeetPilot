import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { db, workspaceMemberships } from '../db/index.js';
import { UnauthenticatedError, ForbiddenError, NoTeamError } from '../utils/errors.js';
import { assertPermission, type WorkspaceAction, type TeamAction } from '../permissions.js';

export async function requireTeam(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  if (!req.userId) {
    return next(new UnauthenticatedError());
  }

  try {
    const [membership] = await db
      .select({
        workspaceId: workspaceMemberships.workspaceId,
        role: workspaceMemberships.role,
      })
      .from(workspaceMemberships)
      .where(eq(workspaceMemberships.userId, req.userId))
      .limit(1);

    if (!membership) {
      return next(new NoTeamError());
    }

    req.teamId = membership.workspaceId;
    req.teamRole = membership.role as 'owner' | 'member';
    next();
  } catch (err) {
    next(err);
  }
}

export function requirePermission(action: WorkspaceAction | TeamAction) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const role = req.teamRole;
    if (!role) {
      return next(new ForbiddenError('Team membership required'));
    }

    try {
      assertPermission(role, action);
      next();
    } catch (err) {
      next(err);
    }
  };
}
