import { and, asc, eq, inArray } from 'drizzle-orm';
import {
  db,
  aiJobs,
  meetings,
  meetingTranscripts,
  meetingAnalyses,
  decisions,
  actionItems,
  meetingChunks,
} from '../db/index.js';
import { storageService, type StorageService } from './storage.service.js';
import { aiClientService, type AiClientService } from './ai-client.service.js';

export function normalizeTranscriptText(raw: string): string {
  const withoutBom = raw.startsWith('\uFEFF') ? raw.slice(1) : raw;
  return withoutBom.replace(/\r\n?/g, '\n');
}

export function normalizeIsoDateOrNull(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
    return null;
  }
  return trimmed;
}

export class JobWorkerService {
  private storage: StorageService;
  private aiClient: AiClientService;
  private pollIntervalMs: number;
  private workspaceId?: string;
  private running = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private currentDrainPromise: Promise<void> | null = null;
  private pendingWakeUp = false;

  constructor(options?: {
    storage?: StorageService;
    aiClient?: AiClientService;
    pollIntervalMs?: number;
    workspaceId?: string;
  }) {
    this.storage = options?.storage ?? storageService;
    this.aiClient = options?.aiClient ?? aiClientService;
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

    let currentStage: 'extracting' | 'analyzing' | 'indexing' = 'extracting';

    try {
      // Check D11 skip-if-done markers up front so retries resume directly at the pending stage
      const [[existingTranscript], [existingAnalysis]] = await Promise.all([
        db
          .select({ id: meetingTranscripts.id, content: meetingTranscripts.content })
          .from(meetingTranscripts)
          .where(eq(meetingTranscripts.meetingId, job.meetingId))
          .limit(1),
        db
          .select({ id: meetingAnalyses.id })
          .from(meetingAnalyses)
          .where(eq(meetingAnalyses.meetingId, job.meetingId))
          .limit(1),
      ]);

      currentStage =
        existingTranscript && existingAnalysis
          ? 'indexing'
          : existingTranscript
            ? 'analyzing'
            : 'extracting';

      await db.transaction(async (tx) => {
        await tx
          .update(aiJobs)
          .set({ status: 'processing', stage: currentStage, error: null })
          .where(eq(aiJobs.id, job.id));
        await tx
          .update(meetings)
          .set({ processingStatus: 'processing' })
          .where(eq(meetings.id, job.meetingId));
      });

      // Stage 1: Extracting (D11 skip-if-done)
      let transcriptContent = existingTranscript?.content;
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
        transcriptContent = normalizedContent;
      }

      if (!transcriptContent) {
        throw new Error('Missing transcript content');
      }

      // Stage 2: Analyzing (Step 5.9, D11 skip-if-done, D14)
      if (!existingAnalysis) {
        if (currentStage !== 'analyzing') {
          currentStage = 'analyzing';
          await db
            .update(aiJobs)
            .set({ stage: 'analyzing', error: null })
            .where(eq(aiJobs.id, job.id));
        }

        const analysisResult = await this.aiClient.analyzeTranscript(transcriptContent);

        await db.transaction(async (tx) => {
          await tx.insert(meetingAnalyses).values({
            meetingId: job.meetingId,
            workspaceId: job.workspaceId,
            summary: analysisResult.summary,
            keyPoints: analysisResult.key_points,
          });

          if (analysisResult.decisions.length > 0) {
            await tx.insert(decisions).values(
              analysisResult.decisions.map((decision) => ({
                meetingId: job.meetingId,
                workspaceId: job.workspaceId,
                title: decision.title,
                description: decision.description,
                sourceExcerpt: decision.source_excerpt,
                evidenceVerified: decision.evidence_verified,
              })),
            );
          }

          if (analysisResult.action_items.length > 0) {
            await tx.insert(actionItems).values(
              analysisResult.action_items.map((item) => ({
                meetingId: job.meetingId,
                workspaceId: job.workspaceId,
                title: item.title,
                description: item.description,
                suggestedOwnerText: item.suggested_owner_text,
                // D14: AI never resolves or assigns users automatically
                assignedUserId: null,
                dueDate: normalizeIsoDateOrNull(item.due_date),
                priority: item.priority,
                status: 'pending' as const,
                sourceExcerpt: item.source_excerpt,
                evidenceVerified: item.evidence_verified,
                // D14: frozen original AI payload
                aiOriginal: item,
              })),
            );
          }
        });
      }

      // Stage 3: Indexing (Step 5.10, D11 skip-if-done, D12, D16)
      if (currentStage !== 'indexing') {
        currentStage = 'indexing';
        await db
          .update(aiJobs)
          .set({ stage: 'indexing', error: null })
          .where(eq(aiJobs.id, job.id));
      }

      const [existingChunk] = await db
        .select({ id: meetingChunks.id })
        .from(meetingChunks)
        .where(eq(meetingChunks.meetingId, job.meetingId))
        .limit(1);

      if (!existingChunk) {
        const embedResult = await this.aiClient.embedTranscript(transcriptContent);
        if (embedResult.chunks.length === 0) {
          throw new Error('AI service returned zero indexable chunks');
        }

        await db.transaction(async (tx) => {
          await tx.insert(meetingChunks).values(
            embedResult.chunks.map((chunk) => ({
              meetingId: job.meetingId,
              workspaceId: job.workspaceId,
              chunkIndex: chunk.chunk_index,
              content: chunk.content,
              embedding: chunk.embedding,
            })),
          );

          await tx
            .update(aiJobs)
            .set({ status: 'completed', stage: 'indexing', error: null })
            .where(eq(aiJobs.id, job.id));
          await tx
            .update(meetings)
            .set({ processingStatus: 'completed' })
            .where(eq(meetings.id, job.meetingId));
        });
      } else {
        await db.transaction(async (tx) => {
          await tx
            .update(aiJobs)
            .set({ status: 'completed', stage: 'indexing', error: null })
            .where(eq(aiJobs.id, job.id));
          await tx
            .update(meetings)
            .set({ processingStatus: 'completed' })
            .where(eq(meetings.id, job.meetingId));
        });
      }
    } catch (err: unknown) {
      const errorMessage =
        err instanceof Error
          ? err.message
          : `Unexpected error during meeting ${currentStage}`;

      try {
        await db.transaction(async (tx) => {
          await tx
            .update(aiJobs)
            .set({ status: 'failed', stage: currentStage, error: errorMessage })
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
      }, this.pollIntervalMs);
      this.timer.unref();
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
