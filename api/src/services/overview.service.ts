import { and, asc, desc, eq, ne, sql } from 'drizzle-orm';
import { aliasedTable } from 'drizzle-orm';
import { db, meetings, tasks, users } from '../db/index.js';
import { assertPermission, type TeamRole } from '../permissions.js';
import { meetingService, type MeetingDetail } from './meeting.service.js';

export interface OverviewTaskItem {
  id: string;
  workspaceId: string;
  sourceActionItemId: string | null;
  sourceMeetingId: string | null;
  sourceMeetingTitle: string | null;
  title: string;
  description: string | null;
  assigneeUserId: string;
  creatorUserId: string;
  status: 'todo' | 'in_progress' | 'completed';
  priority: 'low' | 'medium' | 'high';
  dueDate: string | null;
  createdAt: Date;
  updatedAt: Date;
  assignee?: {
    id: string;
    displayName: string;
    email: string;
  };
}

export interface OverviewSummary {
  counts: {
    meetings: {
      total: number;
      completed: number;
      processing: number;
      failed: number;
    };
    tasks: {
      total: number;
      todo: number;
      inProgress: number;
      completed: number;
      open: number;
      overdue: number;
      myOpen: number;
    };
  };
  upcomingTasks: OverviewTaskItem[];
  myUpcomingTasks: OverviewTaskItem[];
  recentMeetings: MeetingDetail[];
}

const assigneeUser = aliasedTable(users, 'overview_assignee');
const sourceMeeting = aliasedTable(meetings, 'overview_source_meeting');

async function queryUpcomingTasks(
  workspaceId: string,
  assigneeUserId?: string,
): Promise<OverviewTaskItem[]> {
  const conditions = [eq(tasks.workspaceId, workspaceId), ne(tasks.status, 'completed')];
  if (assigneeUserId) {
    conditions.push(eq(tasks.assigneeUserId, assigneeUserId));
  }

  const rows = await db
    .select({
      task: tasks,
      sourceMeetingTitle: sourceMeeting.title,
      assignee: {
        id: assigneeUser.id,
        displayName: assigneeUser.displayName,
        email: assigneeUser.email,
      },
    })
    .from(tasks)
    .leftJoin(assigneeUser, eq(tasks.assigneeUserId, assigneeUser.id))
    .leftJoin(sourceMeeting, eq(tasks.sourceMeetingId, sourceMeeting.id))
    .where(and(...conditions))
    .orderBy(
      sql`${tasks.dueDate} IS NULL ASC`,
      asc(tasks.dueDate),
      sql`CASE ${tasks.priority} WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END ASC`,
      desc(tasks.createdAt),
    )
    .limit(6);

  return rows.map((r) => ({
    ...r.task,
    dueDate: r.task.dueDate ?? null,
    sourceMeetingTitle: r.sourceMeetingTitle ?? null,
    assignee: r.assignee?.id ? r.assignee : undefined,
  }));
}

export class OverviewService {
  static async getOverview(
    workspaceId: string,
    actorUserId: string,
    actorRole: TeamRole,
    todayDateStr: string,
  ): Promise<OverviewSummary> {
    assertPermission(actorRole, 'meetings:view');
    assertPermission(actorRole, 'tasks:view');

    const [meetingStatsRows, taskStatsRows, upcomingTasks, myUpcomingTasks, recentMeetingsRes] =
      await Promise.all([
        db
          .select({
            total: sql<number>`count(*)::int`,
            completed: sql<number>`count(*) filter (where ${meetings.processingStatus} = 'completed')::int`,
            processing: sql<number>`count(*) filter (where ${meetings.processingStatus} in ('queued', 'processing'))::int`,
            failed: sql<number>`count(*) filter (where ${meetings.processingStatus} = 'failed')::int`,
          })
          .from(meetings)
          .where(eq(meetings.workspaceId, workspaceId)),
        db
          .select({
            total: sql<number>`count(*)::int`,
            todo: sql<number>`count(*) filter (where ${tasks.status} = 'todo')::int`,
            inProgress: sql<number>`count(*) filter (where ${tasks.status} = 'in_progress')::int`,
            completed: sql<number>`count(*) filter (where ${tasks.status} = 'completed')::int`,
            overdue: sql<number>`count(*) filter (where ${tasks.status} <> 'completed' and ${tasks.dueDate} is not null and ${tasks.dueDate} < ${todayDateStr}::date)::int`,
            myOpen: sql<number>`count(*) filter (where ${tasks.assigneeUserId} = ${actorUserId} and ${tasks.status} <> 'completed')::int`,
          })
          .from(tasks)
          .where(eq(tasks.workspaceId, workspaceId)),
        queryUpcomingTasks(workspaceId),
        queryUpcomingTasks(workspaceId, actorUserId),
        meetingService.listMeetings(workspaceId, { limit: 5, offset: 0 }),
      ]);

    const mStats = meetingStatsRows[0] ?? {
      total: 0,
      completed: 0,
      processing: 0,
      failed: 0,
    };
    const tStats = taskStatsRows[0] ?? {
      total: 0,
      todo: 0,
      inProgress: 0,
      completed: 0,
      overdue: 0,
      myOpen: 0,
    };

    return {
      counts: {
        meetings: mStats,
        tasks: {
          ...tStats,
          open: tStats.todo + tStats.inProgress,
        },
      },
      upcomingTasks,
      myUpcomingTasks,
      recentMeetings: recentMeetingsRes.meetings,
    };
  }
}
