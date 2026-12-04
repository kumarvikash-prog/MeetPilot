import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import {
  db,
  meetings,
  aiJobs,
  meetingTranscripts,
  meetingAnalyses,
  decisions,
  actionItems,
  tasks,
  users,
} from '../db/index.js';
import { storageService, type StorageService } from './storage.service.js';
import { jobWorker } from './worker.service.js';
import {
  validateUploadedTranscript,
  resolveMeetingTitle,
  type ListMeetingsQuery,
} from '../validators/meeting.validator.js';
import { AppError, NotFoundError } from '../utils/errors.js';

export interface MeetingKeyPoint {
  text: string;
}

export interface MeetingAnalysisDetail {
  id: string;
  summary: string;
  keyPoints: MeetingKeyPoint[];
  createdAt: Date;
}

export interface MeetingDecisionDetail {
  id: string;
  title: string;
  description: string | null;
  sourceExcerpt: string;
  evidenceVerified: boolean;
  createdAt: Date;
}

export interface MeetingActionItemDetail {
  id: string;
  title: string;
  description: string | null;
  suggestedOwnerText: string | null;
  assignedUserId: string | null;
  dueDate: string | null;
  priority: 'low' | 'medium' | 'high';
  status: 'pending' | 'approved' | 'rejected';
  sourceExcerpt: string;
  evidenceVerified: boolean;
  convertedTaskId: string | null;
  convertedTaskStatus: 'todo' | 'in_progress' | 'completed' | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MeetingDetail {
  id: string;
  workspaceId: string;
  title: string;
  uploadedByUserId: string;
  processingStatus: 'queued' | 'processing' | 'completed' | 'failed';
  status: 'queued' | 'processing' | 'completed' | 'failed';
  stage: 'extracting' | 'analyzing' | 'indexing' | null;
  error: string | null;
  hasAnalysis: boolean;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
  uploadedBy?: {
    id: string;
    displayName: string;
    email: string;
  };
  analysis?: MeetingAnalysisDetail | null;
  decisions?: MeetingDecisionDetail[];
  actionItems?: MeetingActionItemDetail[];
}

function formatMeetingDetail(
  meeting: typeof meetings.$inferSelect,
  uploader: { id: string | null; displayName: string | null; email: string | null } | null,
  latestJob: { stage: 'extracting' | 'analyzing' | 'indexing' | null; error: string | null } | undefined,
  hasAnalysis: boolean,
): MeetingDetail {
  return {
    ...meeting,
    status: meeting.processingStatus,
    stage: latestJob?.stage ?? null,
    error: latestJob?.error ?? null,
    hasAnalysis,
    uploadedBy:
      uploader?.id && uploader.displayName && uploader.email
        ? {
            id: uploader.id,
            displayName: uploader.displayName,
            email: uploader.email,
          }
        : undefined,
  };
}

export interface CreateMeetingFromUploadInput {
  workspaceId: string;
  userId: string;
  buffer: Buffer;
  originalname: string;
  rawTitle?: unknown;
}

export class MeetingService {
  constructor(private storage: StorageService = storageService) {}

  async createMeetingFromUpload(input: CreateMeetingFromUploadInput) {
    const { text } = validateUploadedTranscript(input.buffer, input.originalname);
    const title = resolveMeetingTitle(input.rawTitle, input.originalname);

    const meetingId = randomUUID();
    const jobId = randomUUID();

    // D8: Upload file to R2 before DB transaction
    await this.storage.uploadTranscript(input.workspaceId, meetingId, text);

    try {
      const [meeting, job] = await db.transaction(async (tx) => {
        const [createdMeeting] = await tx
          .insert(meetings)
          .values({
            id: meetingId,
            workspaceId: input.workspaceId,
            title,
            uploadedByUserId: input.userId,
            processingStatus: 'queued',
          })
          .returning();

        const [createdJob] = await tx
          .insert(aiJobs)
          .values({
            id: jobId,
            meetingId,
            workspaceId: input.workspaceId,
            status: 'queued',
          })
          .returning();

        return [createdMeeting, createdJob];
      }); 

      // As user uploaded transcript, JobWorker wakeup, no need to wait for 5 seconds
      jobWorker.wakeUp();

      return {
        meeting,
        job,
      };
    } catch (dbError) {
      // D8 / 4.2: Delete uploaded object on failure (best effort)
      await this.storage.deleteTranscript(input.workspaceId, meetingId);
      throw dbError;
    }
  }

  async requeueFailedMeeting(workspaceId: string, meetingId: string) {
    const result = await db.transaction(async (tx) => {
      const [meeting] = await tx
        .select()
        .from(meetings)
        .where(and(eq(meetings.id, meetingId), eq(meetings.workspaceId, workspaceId)))
        .limit(1);

      if (!meeting) {
        throw new NotFoundError('Meeting not found');
      }

      if (meeting.processingStatus !== 'failed') {
        throw new AppError(409, 'MEETING_NOT_FAILED', 'Only failed meetings can be retried');
      }

      const [updatedMeeting] = await tx
        .update(meetings)
        .set({ processingStatus: 'queued' })
        .where(eq(meetings.id, meetingId))
        .returning();

      const [latestJob] = await tx
        .select()
        .from(aiJobs)
        .where(and(eq(aiJobs.meetingId, meetingId), eq(aiJobs.workspaceId, workspaceId)))
        .orderBy(desc(aiJobs.createdAt))
        .limit(1);

      const [requeuedJob] = latestJob
        ? await tx
            .update(aiJobs)
            .set({ status: 'queued', stage: null, error: null })
            .where(eq(aiJobs.id, latestJob.id))
            .returning()
        : await tx
            .insert(aiJobs)
            .values({
              id: randomUUID(),
              meetingId,
              workspaceId,
              status: 'queued',
            })
            .returning();

      return { meeting: updatedMeeting, job: requeuedJob };
    });

    jobWorker.wakeUp();
    return result;
  }

  async listMeetings(
    workspaceId: string,
    query: ListMeetingsQuery,
  ): Promise<{ meetings: MeetingDetail[]; total: number }> {
    const whereClause = eq(meetings.workspaceId, workspaceId);

    const [countRes] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(meetings)
      .where(whereClause);

    const total = countRes?.count ?? 0;

    const rows = await db
      .select({
        meeting: meetings,
        uploader: {
          id: users.id,
          displayName: users.displayName,
          email: users.email,
        },
      })
      .from(meetings)
      .leftJoin(users, eq(meetings.uploadedByUserId, users.id))
      .where(whereClause)
      .orderBy(desc(meetings.createdAt))
      .limit(query.limit)
      .offset(query.offset);

    if (rows.length === 0) {
      return { meetings: [], total };
    }

    const meetingIds = rows.map((r) => r.meeting.id);

    const [jobRows, analysisRows] = await Promise.all([
      db
        .select({
          meetingId: aiJobs.meetingId,
          stage: aiJobs.stage,
          error: aiJobs.error,
        })
        .from(aiJobs)
        .where(and(eq(aiJobs.workspaceId, workspaceId), inArray(aiJobs.meetingId, meetingIds)))
        .orderBy(desc(aiJobs.createdAt)),
      db
        .select({ meetingId: meetingAnalyses.meetingId })
        .from(meetingAnalyses)
        .where(
          and(
            eq(meetingAnalyses.workspaceId, workspaceId),
            inArray(meetingAnalyses.meetingId, meetingIds),
          ),
        ),
    ]);

    const latestJobMap = new Map<
      string,
      { stage: 'extracting' | 'analyzing' | 'indexing' | null; error: string | null }
    >();
    for (const j of jobRows) {
      if (!latestJobMap.has(j.meetingId)) {
        latestJobMap.set(j.meetingId, { stage: j.stage, error: j.error });
      }
    }
    const analysisSet = new Set(analysisRows.map((a) => a.meetingId));

    return {
      meetings: rows.map((r) =>
        formatMeetingDetail(
          r.meeting,
          r.uploader,
          latestJobMap.get(r.meeting.id),
          analysisSet.has(r.meeting.id),
        ),
      ),
      total,
    };
  }

  async getMeetingById(workspaceId: string, meetingId: string): Promise<MeetingDetail> {
    const [row] = await db
      .select({
        meeting: meetings,
        uploader: {
          id: users.id,
          displayName: users.displayName,
          email: users.email,
        },
      })
      .from(meetings)
      .leftJoin(users, eq(meetings.uploadedByUserId, users.id))
      .where(and(eq(meetings.id, meetingId), eq(meetings.workspaceId, workspaceId)))
      .limit(1);

    if (!row) {
      throw new NotFoundError('Meeting not found');
    }

    const [[latestJob], [analysisRow], decisionRows, actionItemRows] = await Promise.all([
      db
        .select({ stage: aiJobs.stage, error: aiJobs.error })
        .from(aiJobs)
        .where(and(eq(aiJobs.meetingId, meetingId), eq(aiJobs.workspaceId, workspaceId)))
        .orderBy(desc(aiJobs.createdAt))
        .limit(1),
      db
        .select({
          id: meetingAnalyses.id,
          summary: meetingAnalyses.summary,
          keyPoints: meetingAnalyses.keyPoints,
          createdAt: meetingAnalyses.createdAt,
        })
        .from(meetingAnalyses)
        .where(
          and(
            eq(meetingAnalyses.meetingId, meetingId),
            eq(meetingAnalyses.workspaceId, workspaceId),
          ),
        )
        .limit(1),
      db
        .select({
          id: decisions.id,
          title: decisions.title,
          description: decisions.description,
          sourceExcerpt: decisions.sourceExcerpt,
          evidenceVerified: decisions.evidenceVerified,
          createdAt: decisions.createdAt,
        })
        .from(decisions)
        .where(
          and(eq(decisions.meetingId, meetingId), eq(decisions.workspaceId, workspaceId)),
        )
        .orderBy(asc(decisions.createdAt)),
      db
        .select({
          id: actionItems.id,
          title: actionItems.title,
          description: actionItems.description,
          suggestedOwnerText: actionItems.suggestedOwnerText,
          assignedUserId: actionItems.assignedUserId,
          dueDate: actionItems.dueDate,
          priority: actionItems.priority,
          status: actionItems.status,
          sourceExcerpt: actionItems.sourceExcerpt,
          evidenceVerified: actionItems.evidenceVerified,
          convertedTaskId: tasks.id,
          convertedTaskStatus: tasks.status,
          createdAt: actionItems.createdAt,
          updatedAt: actionItems.updatedAt,
        })
        .from(actionItems)
        .leftJoin(tasks, eq(tasks.sourceActionItemId, actionItems.id))
        .where(
          and(eq(actionItems.meetingId, meetingId), eq(actionItems.workspaceId, workspaceId)),
        )
        .orderBy(asc(actionItems.createdAt)),
    ]);

    const normalizedKeyPoints: MeetingKeyPoint[] = Array.isArray(analysisRow?.keyPoints)
      ? analysisRow.keyPoints
          .map((kp) =>
            typeof kp === 'object' && kp !== null && 'text' in kp && typeof kp.text === 'string'
              ? { text: kp.text }
              : typeof kp === 'string'
                ? { text: kp }
                : null,
          )
          .filter((kp): kp is MeetingKeyPoint => kp !== null)
      : [];

    return {
      ...formatMeetingDetail(row.meeting, row.uploader, latestJob, Boolean(analysisRow)),
      analysis: analysisRow
        ? {
            id: analysisRow.id,
            summary: analysisRow.summary,
            keyPoints: normalizedKeyPoints,
            createdAt: analysisRow.createdAt,
          }
        : null,
      decisions: decisionRows,
      actionItems: actionItemRows,
    };
  }

  async renameMeeting(
    workspaceId: string,
    meetingId: string,
    title: string,
  ): Promise<MeetingDetail> {
    const [updated] = await db
      .update(meetings)
      .set({ title })
      .where(and(eq(meetings.id, meetingId), eq(meetings.workspaceId, workspaceId)))
      .returning({ id: meetings.id });

    if (!updated) {
      throw new NotFoundError('Meeting not found');
    }

    return this.getMeetingById(workspaceId, meetingId);
  }

  async getMeetingTranscript(workspaceId: string, meetingId: string) {
    const [meeting] = await db
      .select({ id: meetings.id })
      .from(meetings)
      .where(and(eq(meetings.id, meetingId), eq(meetings.workspaceId, workspaceId)))
      .limit(1);

    if (!meeting) {
      throw new NotFoundError('Meeting not found');
    }

    const [transcript] = await db
      .select({
        id: meetingTranscripts.id,
        meetingId: meetingTranscripts.meetingId,
        content: meetingTranscripts.content,
        createdAt: meetingTranscripts.createdAt,
      })
      .from(meetingTranscripts)
      .where(
        and(
          eq(meetingTranscripts.meetingId, meetingId),
          eq(meetingTranscripts.workspaceId, workspaceId),
        ),
      )
      .limit(1);

    if (!transcript) {
      throw new NotFoundError('Transcript not available yet');
    }

    return transcript;
  }
}

export const meetingService = new MeetingService();
