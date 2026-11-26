import { and, asc, eq, inArray } from 'drizzle-orm';
import { db, aiJobs, meetings, meetingTranscripts } from '../db/index.js';
import { storageService, type StorageService } from './storage.service.js';

export function normalizeTranscriptText(raw: string): string {
  const withoutBom = raw.startsWith('\uFEFF') ? raw.slice(1) : raw;
  return withoutBom.replace(/\r\n?/g, '\n');
}

export class JobWorkerService {
  private storage: StorageService;
  private pollIntervalMs: number;
  private workspaceId?: string;
  private running = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private currentDrainPromise: Promise<void> | null = null;
  private pendingWakeUp = false;

  constructor(options?: { storage?: StorageService; pollIntervalMs?: number; workspaceId?: string }) {
    this.storage = options?.storage ?? storageService;
    this.pollIntervalMs = options?.pollIntervalMs ?? 5_000;
    this.workspaceId = options?.workspaceId;
  }

  // D10 rule 2: Mark any jobs left in 'processing' from a prior crash/restart as failed
  async recoverInterruptedJobs(): Promise<number> {
    const whereClause = this.workspaceId
      ? and(eq(aiJobs.status, 'processing'), eq(aiJobs.workspaceId, this.workspaceId))
      : eq(aiJobs.status, 'processing');

    return db.transaction(async (tx) => {
      const interrupted = await tx
        .update(aiJobs)
        .set({
          status: 'failed',
          error: 'Interrupted by a restart',
        })
        .where(whereClause)
        .returning({ id: aiJobs.id, meetingId: aiJobs.meetingId });

      if (interrupted.length > 0) {
        const meetingIds = Array.from(new Set(interrupted.map((j) => j.meetingId)));
        await tx
          .update(meetings)
          .set({ processingStatus: 'failed' })
          .where(inArray(meetings.id, meetingIds));
      }

      return interrupted.length;
    });
  }

  // D10 rule 4 + D11: Pick and process one queued job at a time with full error isolation
  async processNextJob(): Promise<boolean> {
    const whereClause = this.workspaceId
      ? and(eq(aiJobs.status, 'queued'), eq(aiJobs.workspaceId, this.workspaceId))
      : eq(aiJobs.status, 'queued');

    const [job] = await db
      .select()
      .from(aiJobs)
      .where(whereClause)
      .orderBy(asc(aiJobs.createdAt))
      .limit(1);

    if (!job) {
      return false;
    }

    try {
      await db.transaction(async (tx) => {
        await tx
          .update(aiJobs)
          .set({ status: 'processing', stage: 'extracting', error: null })
          .where(eq(aiJobs.id, job.id));
        await tx
          .update(meetings)
          .set({ processingStatus: 'processing' })
          .where(eq(meetings.id, job.meetingId));
      });

      // D11: Skip extraction if transcript row already exists
      const [existingTranscript] = await db
        .select({ id: meetingTranscripts.id })
        .from(meetingTranscripts)
        .where(eq(meetingTranscripts.meetingId, job.meetingId))
        .limit(1);

      if (!existingTranscript) {
        const rawText = await this.storage.getTranscript(job.workspaceId, job.meetingId);
        const normalizedContent = normalizeTranscriptText(rawText);

        if (normalizedContent.includes('\0')) {
          throw new Error('Transcript contains invalid NUL bytes');
        }

        await db.insert(meetingTranscripts).values({
          meetingId: job.meetingId,
          workspaceId: job.workspaceId,
          content: normalizedContent,
        });
      }

      // Step 4 completion: Step 5d will insert analyzing & indexing stages before completed
      await db.transaction(async (tx) => {
        await tx
          .update(aiJobs)
          .set({ status: 'completed', error: null })
          .where(eq(aiJobs.id, job.id));
        await tx
          .update(meetings)
          .set({ processingStatus: 'completed' })
          .where(eq(meetings.id, job.meetingId));
      });
    } catch (err: unknown) {
      const errorMessage =
        err instanceof Error ? err.message : 'Unexpected error during transcript extraction';

      try {
        await db.transaction(async (tx) => {
          await tx
            .update(aiJobs)
            .set({ status: 'failed', stage: 'extracting', error: errorMessage })
            .where(eq(aiJobs.id, job.id));
          await tx
            .update(meetings)
            .set({ processingStatus: 'failed' })
            .where(eq(meetings.id, job.meetingId));
        });
      } catch (persistErr: unknown) {
        console.error(
          `Failed to mark job ${job.id} as failed:`,
          persistErr instanceof Error ? persistErr.message : String(persistErr),
        );
      }
    }

    return true;
  }

  async start(): Promise<void> {
    if (this.running) {
      return;
    }

    this.running = true;
    try {
      const recovered = await this.recoverInterruptedJobs();
      if (recovered > 0) {
        console.log(`Recovered ${recovered} interrupted background job(s) on startup`);
      }
    } catch (err: unknown) {
      console.error(
        'Failed to recover interrupted background jobs on startup:',
        err instanceof Error ? err.message : String(err),
      );
    }

    this.wakeUp();
  }

  wakeUp(): void {
    if (!this.running) {
      return;
    }
    // Cancel the 5-second sleep timer immediately!
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    // If currently processing a job, schedule wake-up after current job completes
    if (this.currentDrainPromise) {
      this.pendingWakeUp = true;
      return;
    }

    this.currentDrainPromise = this.drainQueue().finally(() => {
      this.currentDrainPromise = null;
      if (this.pendingWakeUp && this.running) {
        this.pendingWakeUp = false;
        this.wakeUp();
      }
    });
  }

  private async drainQueue(): Promise<void> {
    try {
      while (this.running) {
        const processed = await this.processNextJob();
        if (!processed) {
          break;
        }
      }
    } catch (err: unknown) {
      console.error(
        'Background worker loop error:',
        err instanceof Error ? err.message : String(err),
      );
    }

    // polling for next job
    if (this.running) {
      this.timer = setTimeout(() => {
        this.timer = null;
        this.wakeUp();
      }, this.pollIntervalMs); // Sleeps for 5,000 ms (5 seconds)
      this.timer.unref(); // Prevents Node.js from waiting for the timer to complete
    }
  }

  async stop(): Promise<void> {
    this.running = false;
    this.pendingWakeUp = false;

    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    if (this.currentDrainPromise) {
      await this.currentDrainPromise;
    }
  }
}

export const jobWorker = new JobWorkerService();
