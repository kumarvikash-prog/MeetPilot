import { and, eq } from 'drizzle-orm';
import {
  db,
  actionItems,
  tasks,
  workspaceMemberships,
} from '../db/index.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../utils/errors.js';
import {
  assertPermission,
  assertCanSetActionItemAssignee,
  assertCanConvertActionItem,
  type TeamRole,
} from '../permissions.js';
import type {
  UpdateActionItemInput,
  ConvertActionItemInput,
} from '../validators/action-item.validator.js';
import { TaskService, type TaskWithUsers } from './task.service.js';

export type ActionItemStatus = 'pending' | 'approved' | 'rejected';

export interface ActionItemDetail {
  id: string;
  meetingId: string;
  workspaceId: string;
  title: string;
  description: string | null;
  suggestedOwnerText: string | null;
  assignedUserId: string | null;
  dueDate: string | null;
  priority: 'low' | 'medium' | 'high';
  status: ActionItemStatus;
  sourceExcerpt: string;
  evidenceVerified: boolean;
  aiOriginal: unknown;
  convertedTaskId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

type DbExecutor = Parameters<Parameters<typeof db.transaction>[0]>[0];

function formatActionItem(
  row: typeof actionItems.$inferSelect,
  convertedTaskId: string | null = null,
): ActionItemDetail {
  return {
    id: row.id,
    meetingId: row.meetingId,
    workspaceId: row.workspaceId,
    title: row.title,
    description: row.description,
    suggestedOwnerText: row.suggestedOwnerText,
    assignedUserId: row.assignedUserId,
    dueDate: row.dueDate,
    priority: row.priority,
    status: row.status,
    sourceExcerpt: row.sourceExcerpt,
    evidenceVerified: row.evidenceVerified,
    aiOriginal: row.aiOriginal,
    convertedTaskId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class ActionItemService {
  private static async assertWorkspaceMember(
    tx: DbExecutor,
    workspaceId: string,
    userId: string,
  ): Promise<void> {
    const [membership] = await tx
      .select({ id: workspaceMemberships.id })
      .from(workspaceMemberships)
      .where(
        and(
          eq(workspaceMemberships.workspaceId, workspaceId),
          eq(workspaceMemberships.userId, userId),
        ),
      )
      .limit(1);

    if (!membership) {
      throw new ValidationError('Assignee must be a member of the team');
    }
  }

  private static async findActionItemAndConversion(
    tx: DbExecutor,
    workspaceId: string,
    actionItemId: string,
  ): Promise<typeof actionItems.$inferSelect> {
    const [item] = await tx
      .select()
      .from(actionItems)
      .where(
        and(
          eq(actionItems.id, actionItemId),
          eq(actionItems.workspaceId, workspaceId),
        ),
      )
      .limit(1);

    if (!item) {
      throw new NotFoundError('Action item not found');
    }

    const [convertedTask] = await tx
      .select({ id: tasks.id })
      .from(tasks)
      .where(eq(tasks.sourceActionItemId, actionItemId))
      .limit(1);

    if (convertedTask) {
      throw new ConflictError(
        'ACTION_ITEM_CONVERTED',
        'Converted action items cannot be modified',
      );
    }

    return item;
  }

  static async updateActionItem(
    workspaceId: string,
    actorUserId: string,
    actorRole: TeamRole,
    actionItemId: string,
    input: UpdateActionItemInput,
  ): Promise<ActionItemDetail> {
    assertPermission(actorRole, 'action_items:review');

    return await db.transaction(async (tx) => {
      await ActionItemService.findActionItemAndConversion(
        tx,
        workspaceId,
        actionItemId,
      );

      if (input.assignedUserId !== undefined) {
        assertCanSetActionItemAssignee(
          { role: actorRole, userId: actorUserId },
          input.assignedUserId,
        );

        if (input.assignedUserId !== null) {
          await ActionItemService.assertWorkspaceMember(
            tx,
            workspaceId,
            input.assignedUserId,
          );
        }
      }

      // aiOriginal is intentionally never included in updates (D14)
      const updates: Partial<typeof actionItems.$inferInsert> = {};
      if (input.title !== undefined) updates.title = input.title;
      if (input.description !== undefined) updates.description = input.description;
      if (input.dueDate !== undefined) updates.dueDate = input.dueDate;
      if (input.priority !== undefined) updates.priority = input.priority;
      if (input.assignedUserId !== undefined) {
        updates.assignedUserId = input.assignedUserId;
      }

      const [updated] = await tx
        .update(actionItems)
        .set(updates)
        .where(
          and(
            eq(actionItems.id, actionItemId),
            eq(actionItems.workspaceId, workspaceId),
          ),
        )
        .returning();

      if (!updated) {
        throw new NotFoundError('Action item not found');
      }

      return formatActionItem(updated, null);
    });
  }

  private static async transitionStatus(
    workspaceId: string,
    actorRole: TeamRole,
    actionItemId: string,
    allowedFrom: readonly ActionItemStatus[],
    targetStatus: ActionItemStatus,
  ): Promise<ActionItemDetail> {
    assertPermission(actorRole, 'action_items:review');

    return await db.transaction(async (tx) => {
      const existing = await ActionItemService.findActionItemAndConversion(
        tx,
        workspaceId,
        actionItemId,
      );

      if (!allowedFrom.includes(existing.status)) {
        throw new ConflictError(
          'INVALID_STATUS_TRANSITION',
          `Cannot transition action item from '${existing.status}' to '${targetStatus}'`,
        );
      }

      const [updated] = await tx
        .update(actionItems)
        .set({ status: targetStatus })
        .where(
          and(
            eq(actionItems.id, actionItemId),
            eq(actionItems.workspaceId, workspaceId),
          ),
        )
        .returning();

      if (!updated) {
        throw new NotFoundError('Action item not found');
      }

      return formatActionItem(updated, null);
    });
  }

  static async approveActionItem(
    workspaceId: string,
    actorRole: TeamRole,
    actionItemId: string,
  ): Promise<ActionItemDetail> {
    return ActionItemService.transitionStatus(
      workspaceId,
      actorRole,
      actionItemId,
      ['pending'],
      'approved',
    );
  }

  static async rejectActionItem(
    workspaceId: string,
    actorRole: TeamRole,
    actionItemId: string,
  ): Promise<ActionItemDetail> {
    return ActionItemService.transitionStatus(
      workspaceId,
      actorRole,
      actionItemId,
      ['pending'],
      'rejected',
    );
  }

  static async reopenActionItem(
    workspaceId: string,
    actorRole: TeamRole,
    actionItemId: string,
  ): Promise<ActionItemDetail> {
    return ActionItemService.transitionStatus(
      workspaceId,
      actorRole,
      actionItemId,
      ['approved', 'rejected'],
      'pending',
    );
  }

  static async convertActionItem(
    workspaceId: string,
    actorUserId: string,
    actorRole: TeamRole,
    actionItemId: string,
    input: ConvertActionItemInput,
  ): Promise<{ task: TaskWithUsers; created: boolean }> {
    assertPermission(actorRole, 'action_items:convert');

    return await db.transaction(async (tx) => {
      const [item] = await tx
        .select()
        .from(actionItems)
        .where(
          and(
            eq(actionItems.id, actionItemId),
            eq(actionItems.workspaceId, workspaceId),
          ),
        )
        .limit(1);

      if (!item) {
        throw new NotFoundError('Action item not found');
      }

      assertCanConvertActionItem(
        { role: actorRole, userId: actorUserId },
        { assignedUserId: item.assignedUserId },
        input.assigneeUserId,
      );

      if (item.status !== 'approved') {
        throw new ConflictError(
          'ACTION_ITEM_NOT_APPROVED',
          'Only approved action items can be converted to tasks',
        );
      }

      const [existingTask] = await tx
        .select({ id: tasks.id })
        .from(tasks)
        .where(
          and(
            eq(tasks.sourceActionItemId, item.id),
            eq(tasks.workspaceId, workspaceId),
          ),
        )
        .limit(1);

      if (existingTask) {
        const task = await TaskService.getTaskWithUsersById(
          tx,
          workspaceId,
          existingTask.id,
        );
        return { task, created: false };
      }

      let targetAssigneeUserId: string;
      if (actorRole === 'member') {
        targetAssigneeUserId = actorUserId;
      } else if (item.assignedUserId !== null) {
        if (
          input.assigneeUserId !== undefined &&
          input.assigneeUserId !== item.assignedUserId
        ) {
          throw new ValidationError(
            'Action item already has a proposed assignee; clear or update it before converting',
          );
        }
        targetAssigneeUserId = item.assignedUserId;
      } else {
        if (!input.assigneeUserId) {
          throw new ValidationError(
            'Assignee is required when converting an unassigned action item',
          );
        }
        targetAssigneeUserId = input.assigneeUserId;
      }

      await ActionItemService.assertWorkspaceMember(
        tx,
        workspaceId,
        targetAssigneeUserId,
      );

      // Idempotent insert under concurrent requests (D§5.1 / Step 6.2)
      const [inserted] = await tx
        .insert(tasks)
        .values({
          workspaceId,
          sourceActionItemId: item.id,
          sourceMeetingId: item.meetingId,
          title: item.title,
          description: item.description,
          assigneeUserId: targetAssigneeUserId,
          creatorUserId: actorUserId,
          status: 'todo',
          priority: item.priority,
          dueDate: item.dueDate,
        })
        .onConflictDoNothing({ target: tasks.sourceActionItemId })
        .returning();

      if (inserted) {
        const task = await TaskService.getTaskWithUsersById(
          tx,
          workspaceId,
          inserted.id,
        );
        return { task, created: true };
      }

      const [winner] = await tx
        .select({ id: tasks.id })
        .from(tasks)
        .where(
          and(
            eq(tasks.sourceActionItemId, item.id),
            eq(tasks.workspaceId, workspaceId),
          ),
        )
        .limit(1);

      if (!winner) {
        throw new NotFoundError('Converted task not found');
      }

      const task = await TaskService.getTaskWithUsersById(
        tx,
        workspaceId,
        winner.id,
      );
      return { task, created: false };
    });
  }
}
