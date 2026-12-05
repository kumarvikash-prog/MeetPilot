import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { db, meetings, meetingChunks, askHistory } from '../db/index.js';
import { config } from '../config.js';
import { assertPermission, type WorkspaceRole } from '../permissions.js';
import { AppError, NotFoundError } from '../utils/errors.js';
import { aiClientService, type AiClientService } from './ai-client.service.js';
import type { AskQuestionInput, ListAskHistoryQuery } from '../validators/ask.validator.js';

export const ABSTENTION_MESSAGE = 'Not enough evidence in your meetings.';
const RETRIEVAL_LIMIT = 8;

export interface AskCitation {
  chunkId: string;
  meetingId: string;
  meetingTitle: string;
  meetingDate: string;
  excerpt: string;
  link: string;
}

export interface AskPayload {
  answerable: boolean;
  answer: string;
  citations: AskCitation[];
}

export interface AskResult extends AskPayload {
  historyId: string;
  createdAt: string;
}

export interface AskHistorySummary {
  id: string;
  question: string;
  answerable: boolean;
  createdAt: string;
}

export interface AskHistoryEntry extends AskHistorySummary {
  answer: string;
  citations: AskCitation[];
}

export interface ListAskHistoryResult {
  entries: AskHistorySummary[];
  total: number;
}

interface RetrievedChunk {
  chunkId: string;
  meetingId: string;
  meetingTitle: string;
  meetingCreatedAt: Date;
  content: string;
  similarity: number;
}

export interface AskServiceDeps {
  aiClient?: AiClientService;
  similarityThreshold?: number;
}

function abstain(): AskPayload {
  return {
    answerable: false,
    answer: ABSTENTION_MESSAGE,
    citations: [],
  };
}

export class AskService {
  private readonly aiClient: AiClientService;
  private readonly similarityThreshold?: number;

  constructor(deps: AskServiceDeps = {}) {
    this.aiClient = deps.aiClient ?? aiClientService;
    this.similarityThreshold = deps.similarityThreshold;
  }

  private async callAi<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err: unknown) {
      if (err instanceof AppError) {
        throw err;
      }
      if (err instanceof Error && err.message.toLowerCase().includes('timed out')) {
        throw new AppError(504, 'AI_TIMEOUT', 'AI service timed out. Please try again.');
      }
      throw new AppError(
        502,
        'AI_SERVICE_ERROR',
        'AI service is temporarily unavailable. Please try again.',
      );
    }
  }

  private async resolveAnswer(
    workspaceId: string,
    role: WorkspaceRole,
    input: AskQuestionInput,
  ): Promise<AskPayload> {
    assertPermission(role, 'ask:query');

    if (input.meetingId) {
      const [meeting] = await db
        .select({ id: meetings.id })
        .from(meetings)
        .where(and(eq(meetings.id, input.meetingId), eq(meetings.workspaceId, workspaceId)))
        .limit(1);

      if (!meeting) {
        throw new NotFoundError('Meeting not found');
      }
    }

    const queryEmbed = await this.callAi(() => this.aiClient.embedQuery(input.question));
    const vectorLiteral = JSON.stringify(queryEmbed.embedding);

    const distanceExpr = sql`${meetingChunks.embedding} <=> ${vectorLiteral}::vector`;
    const similarityExpr = sql<number>`1 - (${meetingChunks.embedding} <=> ${vectorLiteral}::vector)`;

    const conditions = [
      eq(meetingChunks.workspaceId, workspaceId),
      eq(meetings.workspaceId, workspaceId),
      eq(meetings.processingStatus, 'completed'),
    ];
    if (input.meetingId) {
      conditions.push(eq(meetingChunks.meetingId, input.meetingId));
    }

    const retrieved = await db
      .select({
        chunkId: meetingChunks.id,
        meetingId: meetings.id,
        meetingTitle: meetings.title,
        meetingCreatedAt: meetings.createdAt,
        content: meetingChunks.content,
        similarity: similarityExpr,
      })
      .from(meetingChunks)
      .innerJoin(meetings, eq(meetings.id, meetingChunks.meetingId))
      .where(and(...conditions))
      .orderBy(asc(distanceExpr))
      .limit(RETRIEVAL_LIMIT);

    const threshold = this.similarityThreshold ?? config.SIMILARITY_THRESHOLD;
    const qualifying: RetrievedChunk[] = retrieved.filter(
      (row) => Number.isFinite(Number(row.similarity)) && Number(row.similarity) >= threshold,
    );

    if (qualifying.length === 0) {
      return abstain();
    }

    const sourceMap = new Map<string, RetrievedChunk>();
    const sources = qualifying.map((row) => {
      sourceMap.set(row.chunkId, row);
      return {
        source_id: row.chunkId,
        meeting_title: row.meetingTitle,
        meeting_date: row.meetingCreatedAt.toISOString().slice(0, 10),
        content: row.content,
      };
    });

    const aiResponse = await this.callAi(() =>
      this.aiClient.answerQuestion(input.question, sources),
    );

    // Enforce citation integrity in Express even if FastAPI or a mock returns unknown IDs (D18)
    const validIds = Array.from(new Set(aiResponse.citations)).filter((id) => sourceMap.has(id));
    const trimmedAnswer = aiResponse.answer.trim();

    if (!aiResponse.answerable || validIds.length === 0 || !trimmedAnswer) {
      return abstain();
    }

    const citations: AskCitation[] = validIds.map((id) => {
      const chunk = sourceMap.get(id)!;
      return {
        chunkId: chunk.chunkId,
        meetingId: chunk.meetingId,
        meetingTitle: chunk.meetingTitle,
        meetingDate: chunk.meetingCreatedAt.toISOString().slice(0, 10),
        excerpt: chunk.content,
        link: `/meetings/${chunk.meetingId}`,
      };
    });

    return {
      answerable: true,
      answer: trimmedAnswer,
      citations,
    };
  }

  /**
   * Answer a workspace-scoped question and save one private ask_history entry on success (D12, D18, D32).
   * Errors are never saved. Question and answer text are never logged.
   */
  async ask(
    workspaceId: string,
    userId: string,
    role: WorkspaceRole,
    input: AskQuestionInput,
  ): Promise<AskResult> {
    const payload = await this.resolveAnswer(workspaceId, role, input);

    const [saved] = await db
      .insert(askHistory)
      .values({
        userId,
        workspaceId,
        question: input.question,
        answer: payload.answer,
        answerable: payload.answerable,
        citations: payload.citations,
      })
      .returning({
        id: askHistory.id,
        createdAt: askHistory.createdAt,
      });

    return {
      historyId: saved.id,
      createdAt: saved.createdAt.toISOString(),
      ...payload,
    };
  }

  /**
   * List caller's own Ask history in the workspace, newest first (D32).
   */
  async listHistory(
    workspaceId: string,
    userId: string,
    role: WorkspaceRole,
    query: ListAskHistoryQuery,
  ): Promise<ListAskHistoryResult> {
    assertPermission(role, 'ask:history');

    const ownerFilter = and(
      eq(askHistory.workspaceId, workspaceId),
      eq(askHistory.userId, userId),
    );

    const [rows, countRows] = await Promise.all([
      db
        .select({
          id: askHistory.id,
          question: askHistory.question,
          answerable: askHistory.answerable,
          createdAt: askHistory.createdAt,
        })
        .from(askHistory)
        .where(ownerFilter)
        .orderBy(desc(askHistory.createdAt), desc(askHistory.id))
        .limit(query.limit)
        .offset(query.offset),
      db
        .select({ total: sql<number>`count(*)::int` })
        .from(askHistory)
        .where(ownerFilter),
    ]);

    return {
      entries: rows.map((row) => ({
        id: row.id,
        question: row.question,
        answerable: row.answerable,
        createdAt: row.createdAt.toISOString(),
      })),
      total: countRows[0]?.total ?? 0,
    };
  }

  /**
   * Fetch a single Ask history entry if and only if owned by the caller (D32).
   * Non-existent, cross-team, and other teammates' entries (even for Owner) return 404.
   */
  async getHistoryById(
    workspaceId: string,
    userId: string,
    role: WorkspaceRole,
    entryId: string,
  ): Promise<AskHistoryEntry> {
    assertPermission(role, 'ask:history');

    const [row] = await db
      .select({
        id: askHistory.id,
        question: askHistory.question,
        answer: askHistory.answer,
        answerable: askHistory.answerable,
        citations: askHistory.citations,
        createdAt: askHistory.createdAt,
      })
      .from(askHistory)
      .where(
        and(
          eq(askHistory.id, entryId),
          eq(askHistory.workspaceId, workspaceId),
          eq(askHistory.userId, userId),
        ),
      )
      .limit(1);

    if (!row) {
      throw new NotFoundError('History entry not found');
    }

    return {
      id: row.id,
      question: row.question,
      answer: row.answer,
      answerable: row.answerable,
      citations: Array.isArray(row.citations) ? (row.citations as AskCitation[]) : [],
      createdAt: row.createdAt.toISOString(),
    };
  }

  /**
   * Delete a single Ask history entry if and only if owned by the caller (D32).
   */
  async deleteHistoryById(
    workspaceId: string,
    userId: string,
    role: WorkspaceRole,
    entryId: string,
  ): Promise<void> {
    assertPermission(role, 'ask:history');

    const deleted = await db
      .delete(askHistory)
      .where(
        and(
          eq(askHistory.id, entryId),
          eq(askHistory.workspaceId, workspaceId),
          eq(askHistory.userId, userId),
        ),
      )
      .returning({ id: askHistory.id });

    if (deleted.length === 0) {
      throw new NotFoundError('History entry not found');
    }
  }
}

export const askService = new AskService();
