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

export interface AiClientOptions {
  serviceUrl?: string;
  keyOverride?: string;
  timeoutMs?: number;
}

export class AiClientService {
  /**
   * Call FastAPI POST /analyze using X-AI-Key and AI_REQUEST_TIMEOUT_MS (D24, Appendix A).
   * Never logs transcript text or AI_SERVICE_KEY.
   */
  async analyzeTranscript(transcript: string, options?: AiClientOptions): Promise<AnalyzeResponse> {
    const serviceUrl = (options?.serviceUrl ?? config.AI_SERVICE_URL).replace(/\/$/, '');
    const apiKey = options?.keyOverride ?? config.AI_SERVICE_KEY;
    const timeoutMs = options?.timeoutMs ?? config.AI_REQUEST_TIMEOUT_MS;

    if (!apiKey) {
      throw new Error('AI_SERVICE_KEY is not configured');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${serviceUrl}/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-AI-Key': apiKey,
        },
        body: JSON.stringify({ transcript }),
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
        throw new Error(message ? `AI service returned HTTP ${response.status}: ${message}` : `AI service returned HTTP ${response.status}`);
      }

      const raw = await response.json();
      const parsed = analyzeResponseSchema.safeParse(raw);
      if (!parsed.success) {
        throw new Error('AI service returned malformed analysis response');
      }

      return parsed.data;
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error(`AI service /analyze timed out after ${timeoutMs}ms`);
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  }
}

export const aiClientService = new AiClientService();
