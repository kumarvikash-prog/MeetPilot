import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { db, meetings, aiJobs } from '../db/index.js';
import { storageService, type StorageService } from './storage.service.js';
import { jobWorker } from './worker.service.js';
import {
  validateUploadedTranscript,
  resolveMeetingTitle,
} from '../validators/meeting.validator.js';
import { AppError, NotFoundError } from '../utils/errors.js';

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
}

export const meetingService = new MeetingService();
