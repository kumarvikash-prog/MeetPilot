import { z } from 'zod';
import { config } from '../config.js';

export const analyzeResponseSchema = z.object({
  summary: z.string().min(1),
  key_points: z.array(z.object({ text: z.string() })),
  decisions: z.array(
    z.object({
      title: z.string(),
      description: z.string().nullable().optional().transform((v) => v ?? null),
      source_excerpt: z.string().min(1),
      evidence_verified: z.boolean(),
    }),
  ),
  action_items: z.array(
    z.object({
      title: z.string(),
      description: z.string().nullable().optional().transform((v) => v ?? null),
      suggested_owner_text: z.string().nullable().optional().transform((v) => v ?? null),
      due_date: z.string().nullable().optional().transform((v) => v ?? null),
      priority: z.enum(['low', 'medium', 'high']),
      source_excerpt: z.string().min(1),
      evidence_verified: z.boolean(),
    }),
  ),
});

export type AnalyzeResponse = z.infer<typeof analyzeResponseSchema>;

export const embedResponseSchema = z.object({
  chunks: z.array(
    z.object({
      chunk_index: z.number().int().nonnegative(),
      content: z.string().min(1),
      embedding: z.array(z.number().finite()).length(1536),
    }),
  ),
  model: z.string().min(1),
  dimensions: z.literal(1536),
});

export type EmbedResponse = z.infer<typeof embedResponseSchema>;

export const embedQueryResponseSchema = z.object({
  embedding: z.array(z.number().finite()).length(1536),
  model: z.string().min(1),
  dimensions: z.literal(1536),
});

export type EmbedQueryResponse = z.infer<typeof embedQueryResponseSchema>;

export const answerResponseSchema = z.object({
  answerable: z.boolean(),
  answer: z.string(),
  citations: z.array(z.string()),
});

export type AnswerResponse = z.infer<typeof answerResponseSchema>;

export interface AiAnswerSource {
  source_id: string;
  meeting_title: string;
  meeting_date: string | null;
  content: string;
}

export interface AiClientOptions {
  serviceUrl?: string;
  keyOverride?: string;
  timeoutMs?: number;
}

export class AiClientService {
  private async postJson<T>(
    path: string,
    body: unknown,
    schema: z.ZodType<T, z.ZodTypeDef, unknown>,
    malformedMessage: string,
    options?: AiClientOptions,
  ): Promise<T> {
    const serviceUrl = (options?.serviceUrl ?? config.AI_SERVICE_URL).replace(/\/$/, '');
    const apiKey = options?.keyOverride ?? config.AI_SERVICE_KEY;
    const timeoutMs = options?.timeoutMs ?? config.AI_REQUEST_TIMEOUT_MS;

    if (!apiKey) {
      throw new Error('AI_SERVICE_KEY is not configured');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${serviceUrl}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-AI-Key': apiKey,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errPayload = (await response.json().catch(() => null)) as {
          error?: { code?: string; message?: string };
          detail?: string;
        } | null;

        const code = errPayload?.error?.code;
        const message = errPayload?.error?.message ?? errPayload?.detail;
        if (code && message) {
          throw new Error(`AI service error (${code}): ${message}`);
        }
        throw new Error(
          message
            ? `AI service returned HTTP ${response.status}: ${message}`
            : `AI service returned HTTP ${response.status}`,
        );
      }

      const raw = await response.json();
      const parsed = schema.safeParse(raw);
      if (!parsed.success) {
        throw new Error(malformedMessage);
      }

      return parsed.data;
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error(`AI service ${path} timed out after ${timeoutMs}ms`);
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Call FastAPI POST /analyze using X-AI-Key and AI_REQUEST_TIMEOUT_MS (D24, Appendix A).
   * Never logs transcript text or AI_SERVICE_KEY.
   */
  async analyzeTranscript(transcript: string, options?: AiClientOptions): Promise<AnalyzeResponse> {
    return this.postJson(
      '/analyze',
      { transcript },
      analyzeResponseSchema,
      'AI service returned malformed analysis response',
      options,
    );
  }

  /**
   * Call FastAPI POST /embed to chunk and compute 1536-dim vectors (D16, D24).
   * Never logs transcript text or AI_SERVICE_KEY.
   */
  async embedTranscript(transcript: string, options?: AiClientOptions): Promise<EmbedResponse> {
    return this.postJson(
      '/embed',
      { transcript },
      embedResponseSchema,
      'AI service returned malformed embedding response',
      options,
    );
  }

  /**
   * Call FastAPI POST /embed-query to embed a search question with RETRIEVAL_QUERY (D16, D39).
   * Never logs question text or AI_SERVICE_KEY.
   */
  async embedQuery(question: string, options?: AiClientOptions): Promise<EmbedQueryResponse> {
    return this.postJson(
      '/embed-query',
      { question },
      embedQueryResponseSchema,
      'AI service returned malformed query embedding response',
      options,
    );
  }

  /**
   * Call FastAPI POST /answer to generate a source-grounded answer (D18).
   * Never logs question text, sources, answer, or AI_SERVICE_KEY.
   */
  async answerQuestion(
    question: string,
    sources: AiAnswerSource[],
    options?: AiClientOptions,
  ): Promise<AnswerResponse> {
    return this.postJson(
      '/answer',
      { question, sources },
      answerResponseSchema,
      'AI service returned malformed answer response',
      options,
    );
  }
}

export const aiClientService = new AiClientService();
