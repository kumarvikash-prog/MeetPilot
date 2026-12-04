import { eq, and, desc, sql, aliasedTable } from 'drizzle-orm';
import {
  db,
  tasks,
  users,
  workspaceMemberships,
} from '../db/index.js';
import {
  NotFoundError,
  ValidationError,
} from '../utils/errors.js';
import {
  assertPermission,
  assertCanCreateTask,
  assertCanEditTask,
  assertCanChangeTaskAssignee,
  assertCanDeleteTask,
  type TeamRole,
} from '../permissions.js';
import type {
  CreateTaskInput,
  UpdateTaskInput,
  ListTasksQuery,
} from '../validators/task.validator.js';

export interface TaskUserInfo {
  id: string;
  displayName: string;
  email: string;
}

export interface TaskWithUsers {
  id: string;
  workspaceId: string;
  sourceActionItemId: string | null;
  sourceMeetingId: string | null;
  title: string;
  description: string | null;
  assigneeUserId: string;
  creatorUserId: string;
  status: 'todo' | 'in_progress' | 'completed';
  priority: 'low' | 'medium' | 'high';
  dueDate: string | null;
  createdAt: Date;
  updatedAt: Date;
  assignee?: TaskUserInfo;
  creator?: TaskUserInfo;
}

const assigneeUser = aliasedTable(users, 'assignee_user');
const creatorUser = aliasedTable(users, 'creator_user');

export type TaskDbExecutor =
  | typeof db
  | Parameters<Parameters<typeof db.transaction>[0]>[0];

export class TaskService {
  static async getTaskWithUsersById(
    executor: TaskDbExecutor,
    workspaceId: string,
    taskId: string,
  ): Promise<TaskWithUsers> {
    const [row] = await executor
      .select({
        task: tasks,
        assignee: {
          id: assigneeUser.id,
          displayName: assigneeUser.displayName,
          email: assigneeUser.email,
        },
        creator: {
          id: creatorUser.id,
          displayName: creatorUser.displayName,
          email: creatorUser.email,
        },
      })
      .from(tasks)
      .leftJoin(assigneeUser, eq(tasks.assigneeUserId, assigneeUser.id))
      .leftJoin(creatorUser, eq(tasks.creatorUserId, creatorUser.id))
      .where(and(eq(tasks.id, taskId), eq(tasks.workspaceId, workspaceId)))
      .limit(1);

    if (!row) {
      throw new NotFoundError('Task not found');
    }

    return {
      ...row.task,
      dueDate: row.task.dueDate ?? null,
      assignee: row.assignee?.id
        ? {
            id: row.assignee.id,
            displayName: row.assignee.displayName,
            email: row.assignee.email,
          }
        : undefined,
      creator: row.creator?.id
        ? {
            id: row.creator.id,
            displayName: row.creator.displayName,
            email: row.creator.email,
          }
        : undefined,
    };
  }

  /**
   * Create a manual task.
   * Creator is tracked separately from assignee; assignee is required.
   * Owner can create tasks for any team member; Member only for self.
   */
  static async createTask(
    workspaceId: string,
    actorUserId: string,
    actorRole: TeamRole,
    input: CreateTaskInput,
  ): Promise<TaskWithUsers> {
    // 1. Permission check: owner can create for any member; member for self only
    assertCanCreateTask({ role: actorRole, userId: actorUserId }, input.assigneeUserId);

    return await db.transaction(async (tx) => {
      // 2. Validate that target assignee is an active member of this team
      const [membership] = await tx
        .select({ id: workspaceMemberships.id })
        .from(workspaceMemberships)
        .where(
          and(
            eq(workspaceMemberships.workspaceId, workspaceId),
            eq(workspaceMemberships.userId, input.assigneeUserId),
          ),
        )
        .limit(1);

      if (!membership) {
        throw new ValidationError('Assignee must be a member of the team');
      }

      // 3. Insert task with creatorUserId set to actor and assigneeUserId set to target
      const [created] = await tx
        .insert(tasks)
        .values({
          workspaceId,
          creatorUserId: actorUserId,
          assigneeUserId: input.assigneeUserId,
          title: input.title,
          description: input.description ?? null,
          status: input.status ?? 'todo',
          priority: input.priority ?? 'medium',
          dueDate: input.dueDate ?? null,
        })
        .returning();

      const [assignee] = await tx
        .select({
          id: users.id,
          displayName: users.displayName,
          email: users.email,
        })
        .from(users)
        .where(eq(users.id, input.assigneeUserId))
        .limit(1);

      const [creator] = await tx
        .select({
          id: users.id,
          displayName: users.displayName,
          email: users.email,
        })
        .from(users)
        .where(eq(users.id, actorUserId))
        .limit(1);

      return {
        ...created,
        dueDate: created.dueDate ?? null,
        assignee: assignee
          ? {
              id: assignee.id,
              displayName: assignee.displayName,
              email: assignee.email,
            }
          : undefined,
        creator: creator
          ? {
              id: creator.id,
              displayName: creator.displayName,
              email: creator.email,
            }
          : undefined,
      };
    });
  }

  /**
   * Get single task by ID with strict team isolation.
   * Non-existent tasks or tasks from another team return 404 NOT_FOUND.
   */
  static async getTaskById(
    workspaceId: string,
    _actorUserId: string,
    actorRole: TeamRole,
    taskId: string,
  ): Promise<TaskWithUsers> {
    assertPermission(actorRole, 'tasks:view');
    return TaskService.getTaskWithUsersById(db, workspaceId, taskId);
  }

  /**
   * List tasks within the caller's team.
   * Supports filtering by status and assignee (including 'me'), with pagination.
   */
  static async listTasks(
    workspaceId: string,
    actorUserId: string,
    actorRole: TeamRole,
    query: ListTasksQuery,
  ): Promise<{ tasks: TaskWithUsers[]; total: number }> {
    assertPermission(actorRole, 'tasks:view');

    const conditions = [eq(tasks.workspaceId, workspaceId)];

    if (query.status) {
      conditions.push(eq(tasks.status, query.status));
    }

    if (query.priority) {
      conditions.push(eq(tasks.priority, query.priority));
    }

    if (query.assignee) {
      if (query.assignee === 'me') {
        conditions.push(eq(tasks.assigneeUserId, actorUserId));
      } else {
        conditions.push(eq(tasks.assigneeUserId, query.assignee));
      }
    }

    const whereClause = and(...conditions);

    const [countRes] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(tasks)
      .where(whereClause);

    const total = countRes?.count ?? 0;

    const rows = await db
      .select({
        task: tasks,
        assignee: {
          id: assigneeUser.id,
          displayName: assigneeUser.displayName,
          email: assigneeUser.email,
        },
        creator: {
          id: creatorUser.id,
          displayName: creatorUser.displayName,
          email: creatorUser.email,
        },
      })
      .from(tasks)
      .leftJoin(assigneeUser, eq(tasks.assigneeUserId, assigneeUser.id))
      .leftJoin(creatorUser, eq(tasks.creatorUserId, creatorUser.id))
      .where(whereClause)
      .orderBy(desc(tasks.createdAt))
      .limit(query.limit)
      .offset(query.offset);

    const taskList: TaskWithUsers[] = rows.map((r) => ({
      ...r.task,
      dueDate: r.task.dueDate ?? null,
      assignee: r.assignee?.id
        ? {
            id: r.assignee.id,
            displayName: r.assignee.displayName,
            email: r.assignee.email,
          }
        : undefined,
      creator: r.creator?.id
        ? {
            id: r.creator.id,
            displayName: r.creator.displayName,
            email: r.creator.email,
          }
        : undefined,
    }));

    return { tasks: taskList, total };
  }

  /**
   * Update task with row-level locking for concurrency safety.
   * Explicitly separates assignee-change authorization (Owner only) from
   * general task editing (Owner can edit any; Member can edit assigned to them).
   */
  static async updateTask(
    workspaceId: string,
    actorUserId: string,
    actorRole: TeamRole,
    taskId: string,
    input: UpdateTaskInput,
  ): Promise<TaskWithUsers> {
    return await db.transaction(async (tx) => {
      // 1. Acquire exclusive row lock on target task
      const [existingTask] = await tx
        .select()
        .from(tasks)
        .where(and(eq(tasks.id, taskId), eq(tasks.workspaceId, workspaceId)))
        .for('update');

      if (!existingTask) {
        throw new NotFoundError('Task not found');
      }

      // 2. Explicit separate authorization: assignee change
      const isAssigneeChange =
        input.assigneeUserId !== undefined &&
        input.assigneeUserId !== existingTask.assigneeUserId;

      if (isAssigneeChange) {
        assertCanChangeTaskAssignee(actorRole);

        // Verify target assignee belongs to this team
        const [targetMembership] = await tx
          .select({ id: workspaceMemberships.id })
          .from(workspaceMemberships)
          .where(
            and(
              eq(workspaceMemberships.workspaceId, workspaceId),
              eq(workspaceMemberships.userId, input.assigneeUserId!),
            ),
          )
          .limit(1);

        if (!targetMembership) {
          throw new ValidationError('Assignee must be a member of the team');
        }
      }

      // 3. General task edit authorization check
      assertCanEditTask({ role: actorRole, userId: actorUserId }, existingTask);

      // 4. Update the task row
      const [updated] = await tx
        .update(tasks)
        .set({
          title: input.title !== undefined ? input.title : existingTask.title,
          description:
            input.description !== undefined ? input.description : existingTask.description,
          assigneeUserId:
            input.assigneeUserId !== undefined
              ? input.assigneeUserId
              : existingTask.assigneeUserId,
          status: input.status !== undefined ? input.status : existingTask.status,
          priority: input.priority !== undefined ? input.priority : existingTask.priority,
          dueDate: input.dueDate !== undefined ? input.dueDate : existingTask.dueDate,
          updatedAt: new Date(),
        })
        .where(eq(tasks.id, taskId))
        .returning();

      const targetAssigneeId =
        input.assigneeUserId !== undefined ? input.assigneeUserId : existingTask.assigneeUserId;

      const [assignee] = await tx
        .select({
          id: users.id,
          displayName: users.displayName,
          email: users.email,
        })
        .from(users)
        .where(eq(users.id, targetAssigneeId))
        .limit(1);

      const [creator] = await tx
        .select({
          id: users.id,
          displayName: users.displayName,
          email: users.email,
        })
        .from(users)
        .where(eq(users.id, existingTask.creatorUserId))
        .limit(1);

      return {
        ...updated,
        dueDate: updated.dueDate ?? null,
        assignee: assignee
          ? {
              id: assignee.id,
              displayName: assignee.displayName,
              email: assignee.email,
            }
          : undefined,
        creator: creator
          ? {
              id: creator.id,
              displayName: creator.displayName,
              email: creator.email,
            }
          : undefined,
      };
    });
  }

  /**
   * Delete task with row-level locking for concurrency safety.
   * Owner can delete any task; Member can only delete tasks they created
   * that are still assigned to them (D5).
   */
  static async deleteTask(
    workspaceId: string,
    actorUserId: string,
    actorRole: TeamRole,
    taskId: string,
  ): Promise<{ success: true; id: string }> {
    return await db.transaction(async (tx) => {
      // 1. Acquire exclusive row lock on target task
      const [existingTask] = await tx
        .select()
        .from(tasks)
        .where(and(eq(tasks.id, taskId), eq(tasks.workspaceId, workspaceId)))
        .for('update');

      if (!existingTask) {
        throw new NotFoundError('Task not found');
      }

      // 2. Evaluate delete authorization
      assertCanDeleteTask({ role: actorRole, userId: actorUserId }, existingTask);

      // 3. Delete the task
      await tx.delete(tasks).where(eq(tasks.id, taskId));

      return { success: true, id: taskId };
    });
  }
}
