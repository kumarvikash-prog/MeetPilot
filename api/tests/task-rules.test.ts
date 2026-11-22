import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import {
  can,
  canTask,
  canChangeTaskAssignee,
  canCreateTask,
  canEditTask,
  canDeleteTask,
  assertCanChangeTaskAssignee,
  assertCanCreateTask,
  assertCanEditTask,
  assertCanDeleteTask,
  assertTaskPermission,
  type TeamRole,
  type TaskAction,
} from '../src/permissions.js';
import { TaskService } from '../src/services/task.service.js';
import {
  db,
  users,
  workspaces,
  workspaceMemberships,
  tasks,
} from '../src/db/index.js';
import { PasswordService } from '../src/services/password.service.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../src/utils/errors.js';
import { inArray, eq } from 'drizzle-orm';

describe('Task Authorization Rules & TaskService (Step 3.1, §5.1, D4, D5)', () => {
  // -------------------------------------------------------------------------
  // Part 1: Table-Driven Unit Tests for §5.1 Task Permissions
  // -------------------------------------------------------------------------
  describe('Table-Driven Permissions Matrix (§5.1, D4, D5)', () => {
    describe('1. Task Viewing (tasks:view)', () => {
      const viewCases: { role: TeamRole; expected: boolean }[] = [
        { role: 'owner', expected: true },
        { role: 'member', expected: true },
      ];

      it.each(viewCases)('role $role has tasks:view = $expected', ({ role, expected }) => {
        expect(can(role, 'tasks:view')).toBe(expected);
        expect(canTask({ role, userId: 'user-1' }, 'tasks:view')).toBe(expected);
      });
    });

    describe('2. Manual Task Creation (tasks:create, D4)', () => {
      const createCases = [
        {
          scenario: 'Owner creates task assigned to self',
          actor: { role: 'owner' as TeamRole, userId: 'owner-id' },
          targetAssigneeId: 'owner-id',
          expected: true,
        },
        {
          scenario: 'Owner creates task assigned to another team member',
          actor: { role: 'owner' as TeamRole, userId: 'owner-id' },
          targetAssigneeId: 'member-id-1',
          expected: true,
        },
        {
          scenario: 'Member creates task assigned to self',
          actor: { role: 'member' as TeamRole, userId: 'member-id-1' },
          targetAssigneeId: 'member-id-1',
          expected: true,
        },
        {
          scenario: 'Member creates task assigned to another member (forbidden)',
          actor: { role: 'member' as TeamRole, userId: 'member-id-1' },
          targetAssigneeId: 'member-id-2',
          expected: false,
        },
        {
          scenario: 'Member creates task assigned to owner (forbidden)',
          actor: { role: 'member' as TeamRole, userId: 'member-id-1' },
          targetAssigneeId: 'owner-id',
          expected: false,
        },
      ];

      it.each(createCases)('$scenario -> $expected', ({ actor, targetAssigneeId, expected }) => {
        expect(canCreateTask(actor, targetAssigneeId)).toBe(expected);
        expect(canTask(actor, 'tasks:create', { targetAssigneeUserId: targetAssigneeId })).toBe(
          expected,
        );

        if (expected) {
          expect(() => assertCanCreateTask(actor, targetAssigneeId)).not.toThrow();
        } else {
          expect(() => assertCanCreateTask(actor, targetAssigneeId)).toThrow(ForbiddenError);
          expect(() =>
            assertTaskPermission(actor, 'tasks:create', {
              targetAssigneeUserId: targetAssigneeId,
            }),
          ).toThrow(ForbiddenError);
        }
      });
    });

    describe('3. Assignee-Change Authorization (tasks:change_assignee - Explicit Separate Rule)', () => {
      const assigneeChangeCases: { role: TeamRole; expected: boolean }[] = [
        { role: 'owner', expected: true },
        { role: 'member', expected: false },
      ];

      it.each(assigneeChangeCases)(
        'role $role canChangeTaskAssignee = $expected',
        ({ role, expected }) => {
          expect(canChangeTaskAssignee(role)).toBe(expected);
          expect(can(role, 'tasks:change_assignee')).toBe(expected);
          expect(canTask({ role, userId: 'any-user' }, 'tasks:change_assignee')).toBe(expected);

          if (expected) {
            expect(() => assertCanChangeTaskAssignee(role)).not.toThrow();
          } else {
            expect(() => assertCanChangeTaskAssignee(role)).toThrow(ForbiddenError);
          }
        },
      );
    });

    describe('4. Task Editing & Status Change (tasks:edit, §5.1)', () => {
      const editCases = [
        {
          scenario: 'Owner edits task assigned to self (created by owner)',
          actor: { role: 'owner' as TeamRole, userId: 'owner-id' },
          task: { creatorUserId: 'owner-id', assigneeUserId: 'owner-id' },
          expected: true,
        },
        {
          scenario: 'Owner edits task assigned to member (created by member)',
          actor: { role: 'owner' as TeamRole, userId: 'owner-id' },
          task: { creatorUserId: 'member-1', assigneeUserId: 'member-1' },
          expected: true,
        },
        {
          scenario: 'Owner edits task assigned to member 2 (created by member 1)',
          actor: { role: 'owner' as TeamRole, userId: 'owner-id' },
          task: { creatorUserId: 'member-1', assigneeUserId: 'member-2' },
          expected: true,
        },
        {
          scenario: 'Member edits task assigned to self (created by self)',
          actor: { role: 'member' as TeamRole, userId: 'member-1' },
          task: { creatorUserId: 'member-1', assigneeUserId: 'member-1' },
          expected: true,
        },
        {
          scenario: 'Member edits task assigned to self (created by owner)',
          actor: { role: 'member' as TeamRole, userId: 'member-1' },
          task: { creatorUserId: 'owner-id', assigneeUserId: 'member-1' },
          expected: true,
        },
        {
          scenario: 'Member edits task assigned to another member (forbidden)',
          actor: { role: 'member' as TeamRole, userId: 'member-1' },
          task: { creatorUserId: 'member-1', assigneeUserId: 'member-2' },
          expected: false,
        },
        {
          scenario: 'Member edits task assigned to owner (forbidden)',
          actor: { role: 'member' as TeamRole, userId: 'member-1' },
          task: { creatorUserId: 'owner-id', assigneeUserId: 'owner-id' },
          expected: false,
        },
      ];

      it.each(editCases)('$scenario -> $expected', ({ actor, task, expected }) => {
        expect(canEditTask(actor, task)).toBe(expected);
        expect(canTask(actor, 'tasks:edit', { task })).toBe(expected);

        if (expected) {
          expect(() => assertCanEditTask(actor, task)).not.toThrow();
        } else {
          expect(() => assertCanEditTask(actor, task)).toThrow(ForbiddenError);
          expect(() => assertTaskPermission(actor, 'tasks:edit', { task })).toThrow(
            ForbiddenError,
          );
        }
      });

      it('rejects member edit if patch attempts to change assignee', () => {
        const actor = { role: 'member' as TeamRole, userId: 'member-1' };
        const task = { creatorUserId: 'member-1', assigneeUserId: 'member-1' };
        const patch = { assigneeUserId: 'member-2' };

        expect(canTask(actor, 'tasks:edit', { task, patch })).toBe(false);
        expect(() => assertTaskPermission(actor, 'tasks:edit', { task, patch })).toThrow(
          ForbiddenError,
        );
      });
    });

    describe('5. Task Deletion (tasks:delete, D5 Exhaustive Matrix)', () => {
      const deleteCases = [
        // Owner combinations
        {
          scenario: 'Owner deletes task (created by owner, assigned to owner)',
          actor: { role: 'owner' as TeamRole, userId: 'owner-id' },
          task: { creatorUserId: 'owner-id', assigneeUserId: 'owner-id' },
          expected: true,
        },
        {
          scenario: 'Owner deletes task (created by owner, assigned to member)',
          actor: { role: 'owner' as TeamRole, userId: 'owner-id' },
          task: { creatorUserId: 'owner-id', assigneeUserId: 'member-1' },
          expected: true,
        },
        {
          scenario: 'Owner deletes task (created by member, assigned to owner)',
          actor: { role: 'owner' as TeamRole, userId: 'owner-id' },
          task: { creatorUserId: 'member-1', assigneeUserId: 'owner-id' },
          expected: true,
        },
        {
          scenario: 'Owner deletes task (created by member, assigned to member)',
          actor: { role: 'owner' as TeamRole, userId: 'owner-id' },
          task: { creatorUserId: 'member-1', assigneeUserId: 'member-1' },
          expected: true,
        },
        // Member combinations (D5: creator must be self AND assignee must still be self)
        {
          scenario: 'Member deletes task created by self AND assigned to self',
          actor: { role: 'member' as TeamRole, userId: 'member-1' },
          task: { creatorUserId: 'member-1', assigneeUserId: 'member-1' },
          expected: true,
        },
        {
          scenario: 'Member deletes task created by self but assigned to other (forbidden)',
          actor: { role: 'member' as TeamRole, userId: 'member-1' },
          task: { creatorUserId: 'member-1', assigneeUserId: 'member-2' },
          expected: false,
        },
        {
          scenario: 'Member deletes task created by other even if assigned to member (forbidden)',
          actor: { role: 'member' as TeamRole, userId: 'member-1' },
          task: { creatorUserId: 'owner-id', assigneeUserId: 'member-1' },
          expected: false,
        },
        {
          scenario: 'Member deletes task created by other and assigned to other (forbidden)',
          actor: { role: 'member' as TeamRole, userId: 'member-1' },
          task: { creatorUserId: 'owner-id', assigneeUserId: 'member-2' },
          expected: false,
        },
      ];

      it.each(deleteCases)('$scenario -> $expected', ({ actor, task, expected }) => {
        expect(canDeleteTask(actor, task)).toBe(expected);
        expect(canTask(actor, 'tasks:delete', { task })).toBe(expected);

        if (expected) {
          expect(() => assertCanDeleteTask(actor, task)).not.toThrow();
        } else {
          expect(() => assertCanDeleteTask(actor, task)).toThrow(ForbiddenError);
          expect(() => assertTaskPermission(actor, 'tasks:delete', { task })).toThrow(
            ForbiddenError,
          );
        }
      });
    });
  });

  // -------------------------------------------------------------------------
  // Part 2: TaskService Integration Tests (Database, Team Isolation, Row-Locks)
  // -------------------------------------------------------------------------
  describe('TaskService Integration & Database Operations', () => {
    const testRunId = `test-task-${Date.now()}`;
    let team1Id: string;
    let team2Id: string;

    let userOwner1: { id: string; email: string };
    let userMemberB: { id: string; email: string };
    let userMemberC: { id: string; email: string };
    let userOwner2: { id: string; email: string }; // Team 2

    const createdTaskIds: string[] = [];

    beforeAll(async () => {
      const passwordHash = await PasswordService.hash('SecurePassword123!');

      // Create 4 isolated test users
      const insertedUsers = await db
        .insert(users)
        .values([
          {
            email: `${testRunId}-owner1@example.com`,
            displayName: 'Owner One',
            passwordHash,
          },
          {
            email: `${testRunId}-memberB@example.com`,
            displayName: 'Member B',
            passwordHash,
          },
          {
            email: `${testRunId}-memberC@example.com`,
            displayName: 'Member C',
            passwordHash,
          },
          {
            email: `${testRunId}-owner2@example.com`,
            displayName: 'Owner Two',
            passwordHash,
          },
        ])
        .returning();

      userOwner1 = { id: insertedUsers[0].id, email: insertedUsers[0].email };
      userMemberB = { id: insertedUsers[1].id, email: insertedUsers[1].email };
      userMemberC = { id: insertedUsers[2].id, email: insertedUsers[2].email };
      userOwner2 = { id: insertedUsers[3].id, email: insertedUsers[3].email };

      // Create Team 1 (Owner: userOwner1, Members: userMemberB, userMemberC)
      const [team1] = await db
        .insert(workspaces)
        .values({ name: `${testRunId}-Team1` })
        .returning();
      team1Id = team1.id;

      await db.insert(workspaceMemberships).values([
        { workspaceId: team1Id, userId: userOwner1.id, role: 'owner' },
        { workspaceId: team1Id, userId: userMemberB.id, role: 'member' },
        { workspaceId: team1Id, userId: userMemberC.id, role: 'member' },
      ]);

      // Create Team 2 (Owner: userOwner2)
      const [team2] = await db
        .insert(workspaces)
        .values({ name: `${testRunId}-Team2` })
        .returning();
      team2Id = team2.id;

      await db.insert(workspaceMemberships).values([
        { workspaceId: team2Id, userId: userOwner2.id, role: 'owner' },
      ]);
    });

    afterAll(async () => {
      // Clean up test tasks
      if (createdTaskIds.length > 0) {
        await db.delete(tasks).where(inArray(tasks.id, createdTaskIds));
      }
      // Clean up memberships
      await db
        .delete(workspaceMemberships)
        .where(inArray(workspaceMemberships.workspaceId, [team1Id, team2Id]));
      // Clean up teams
      await db.delete(workspaces).where(inArray(workspaces.id, [team1Id, team2Id]));
      // Clean up users
      await db.delete(users).where(
        inArray(users.id, [
          userOwner1.id,
          userMemberB.id,
          userMemberC.id,
          userOwner2.id,
        ]),
      );
    });

    it('creates a task with separate creator and required assignee', async () => {
      // Owner 1 creates task assigned to Member B
      const task = await TaskService.createTask(team1Id, userOwner1.id, 'owner', {
        title: 'Review quarterly figures',
        description: 'Verify Q3 ledger balance',
        assigneeUserId: userMemberB.id,
        status: 'todo',
        priority: 'high',
        dueDate: '2026-12-01',
      });

      createdTaskIds.push(task.id);

      expect(task.id).toBeDefined();
      expect(task.workspaceId).toBe(team1Id);
      expect(task.creatorUserId).toBe(userOwner1.id);
      expect(task.assigneeUserId).toBe(userMemberB.id);
      expect(task.title).toBe('Review quarterly figures');
      expect(task.description).toBe('Verify Q3 ledger balance');
      expect(task.status).toBe('todo');
      expect(task.priority).toBe('high');
      expect(task.dueDate).toBe('2026-12-01');
    });

    it('allows a member to create a task for themselves only', async () => {
      const task = await TaskService.createTask(team1Id, userMemberB.id, 'member', {
        title: 'Prepare personal notes',
        assigneeUserId: userMemberB.id,
      });

      createdTaskIds.push(task.id);

      expect(task.creatorUserId).toBe(userMemberB.id);
      expect(task.assigneeUserId).toBe(userMemberB.id);
      expect(task.status).toBe('todo');
      expect(task.priority).toBe('medium');
    });

    it('rejects task creation when a member attempts to assign to someone else', async () => {
      await expect(
        TaskService.createTask(team1Id, userMemberB.id, 'member', {
          title: 'Delegated task',
          assigneeUserId: userMemberC.id,
        }),
      ).rejects.toThrow(ForbiddenError);
    });

    it('rejects task creation when target assignee is not in the team', async () => {
      await expect(
        TaskService.createTask(team1Id, userOwner1.id, 'owner', {
          title: 'Cross-team task',
          assigneeUserId: userOwner2.id, // User from Team 2
        }),
      ).rejects.toThrow(ValidationError);
    });

    it('retrieves task details with creator and assignee summaries and strict team isolation', async () => {
      const created = await TaskService.createTask(team1Id, userOwner1.id, 'owner', {
        title: 'Inspect DB triggers',
        assigneeUserId: userMemberC.id,
      });
      createdTaskIds.push(created.id);

      // Caller from same team can view
      const fetched = await TaskService.getTaskById(
        team1Id,
        userMemberB.id,
        'member',
        created.id,
      );

      expect(fetched.id).toBe(created.id);
      expect(fetched.assignee?.id).toBe(userMemberC.id);
      expect(fetched.assignee?.email).toBe(userMemberC.email);
      expect(fetched.creator?.id).toBe(userOwner1.id);
      expect(fetched.creator?.email).toBe(userOwner1.email);

      // Caller from Team 2 gets 404 NOT_FOUND (preventing tenant probing)
      await expect(
        TaskService.getTaskById(team2Id, userOwner2.id, 'owner', created.id),
      ).rejects.toThrow(NotFoundError);
    });

    it('lists tasks filtered by status and assignee with team isolation', async () => {
      const list = await TaskService.listTasks(team1Id, userMemberB.id, 'member', {
        limit: 10,
        offset: 0,
      });

      expect(list.total).toBeGreaterThanOrEqual(3);
      expect(list.tasks.every((t) => t.workspaceId === team1Id)).toBe(true);

      // Filter by assignee = 'me'
      const myTasks = await TaskService.listTasks(team1Id, userMemberB.id, 'member', {
        assignee: 'me',
        limit: 10,
        offset: 0,
      });

      expect(myTasks.tasks.every((t) => t.assigneeUserId === userMemberB.id)).toBe(true);

      // Team 2 sees zero tasks from Team 1
      const team2List = await TaskService.listTasks(team2Id, userOwner2.id, 'owner', {
        limit: 10,
        offset: 0,
      });

      expect(team2List.total).toBe(0);
      expect(team2List.tasks.length).toBe(0);
    });

    it('allows a member to update their own assigned task (status, title)', async () => {
      const task = await TaskService.createTask(team1Id, userMemberB.id, 'member', {
        title: 'Draft documentation',
        assigneeUserId: userMemberB.id,
        status: 'todo',
      });
      createdTaskIds.push(task.id);

      const updated = await TaskService.updateTask(
        team1Id,
        userMemberB.id,
        'member',
        task.id,
        {
          title: 'Draft documentation v2',
          status: 'in_progress',
        },
      );

      expect(updated.title).toBe('Draft documentation v2');
      expect(updated.status).toBe('in_progress');
    });

    it('forbids a member from editing a task assigned to someone else', async () => {
      const task = await TaskService.createTask(team1Id, userOwner1.id, 'owner', {
        title: 'Task for C',
        assigneeUserId: userMemberC.id,
      });
      createdTaskIds.push(task.id);

      // Member B attempts to edit Member C's task
      await expect(
        TaskService.updateTask(team1Id, userMemberB.id, 'member', task.id, {
          title: 'Tampered title',
        }),
      ).rejects.toThrow(ForbiddenError);
    });

    it('forbids a member from changing the assignee even on their own task', async () => {
      const task = await TaskService.createTask(team1Id, userMemberB.id, 'member', {
        title: 'Self task',
        assigneeUserId: userMemberB.id,
      });
      createdTaskIds.push(task.id);

      // Member B tries to reassign to Member C
      await expect(
        TaskService.updateTask(team1Id, userMemberB.id, 'member', task.id, {
          assigneeUserId: userMemberC.id,
        }),
      ).rejects.toThrow(ForbiddenError);
    });

    it('allows an owner to change the assignee to any team member', async () => {
      const task = await TaskService.createTask(team1Id, userMemberB.id, 'member', {
        title: 'Task to be reassigned',
        assigneeUserId: userMemberB.id,
      });
      createdTaskIds.push(task.id);

      const reassigned = await TaskService.updateTask(
        team1Id,
        userOwner1.id,
        'owner',
        task.id,
        {
          assigneeUserId: userMemberC.id,
        },
      );

      expect(reassigned.assigneeUserId).toBe(userMemberC.id);
    });

    it('rejects owner reassignment when target is outside the team', async () => {
      const task = await TaskService.createTask(team1Id, userOwner1.id, 'owner', {
        title: 'Target outside team',
        assigneeUserId: userMemberB.id,
      });
      createdTaskIds.push(task.id);

      await expect(
        TaskService.updateTask(team1Id, userOwner1.id, 'owner', task.id, {
          assigneeUserId: userOwner2.id, // Team 2 user
        }),
      ).rejects.toThrow(ValidationError);
    });

    it('allows a member to delete a task created by self AND assigned to self', async () => {
      const task = await TaskService.createTask(team1Id, userMemberB.id, 'member', {
        title: 'Task to be deleted by self',
        assigneeUserId: userMemberB.id,
      });

      const res = await TaskService.deleteTask(
        team1Id,
        userMemberB.id,
        'member',
        task.id,
      );

      expect(res.success).toBe(true);
      expect(res.id).toBe(task.id);

      // Verifying deletion
      await expect(
        TaskService.getTaskById(team1Id, userOwner1.id, 'owner', task.id),
      ).rejects.toThrow(NotFoundError);
    });

    it('forbids a member from deleting a task created by someone else even if assigned to member', async () => {
      // Owner created the task for Member B
      const task = await TaskService.createTask(team1Id, userOwner1.id, 'owner', {
        title: 'Assigned to B by Owner',
        assigneeUserId: userMemberB.id,
      });
      createdTaskIds.push(task.id);

      await expect(
        TaskService.deleteTask(team1Id, userMemberB.id, 'member', task.id),
      ).rejects.toThrow(ForbiddenError);
    });

    it('forbids a member from deleting a task created by self once reassigned to someone else', async () => {
      // Member B created task
      const task = await TaskService.createTask(team1Id, userMemberB.id, 'member', {
        title: 'Created by B then reassigned',
        assigneeUserId: userMemberB.id,
      });
      createdTaskIds.push(task.id);

      // Owner reassigned to Member C
      await TaskService.updateTask(team1Id, userOwner1.id, 'owner', task.id, {
        assigneeUserId: userMemberC.id,
      });

      // Member B tries to delete it -> D5 rule prevents deletion
      await expect(
        TaskService.deleteTask(team1Id, userMemberB.id, 'member', task.id),
      ).rejects.toThrow(ForbiddenError);
    });

    it('allows an owner to delete any task in the team', async () => {
      const task = await TaskService.createTask(team1Id, userMemberB.id, 'member', {
        title: 'Member task deleted by owner',
        assigneeUserId: userMemberB.id,
      });

      const res = await TaskService.deleteTask(
        team1Id,
        userOwner1.id,
        'owner',
        task.id,
      );

      expect(res.success).toBe(true);
    });

    it('returns 404 NOT_FOUND when updating or deleting a task in another team', async () => {
      const task = await TaskService.createTask(team1Id, userOwner1.id, 'owner', {
        title: 'Team 1 Task',
        assigneeUserId: userMemberB.id,
      });
      createdTaskIds.push(task.id);

      // Owner 2 from Team 2 tries to update
      await expect(
        TaskService.updateTask(team2Id, userOwner2.id, 'owner', task.id, {
          title: 'Hacked',
        }),
      ).rejects.toThrow(NotFoundError);

      // Owner 2 from Team 2 tries to delete
      await expect(
        TaskService.deleteTask(team2Id, userOwner2.id, 'owner', task.id),
      ).rejects.toThrow(NotFoundError);
    });
  });
});
