import { randomUUID } from 'node:crypto';
import { db, meetings, aiJobs } from '../db/index.js';
import { storageService, type StorageService } from './storage.service.js';
import {
  validateUploadedTranscript,
  resolveMeetingTitle,
} from '../validators/meeting.validator.js';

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
}

export const meetingService = new MeetingService();
