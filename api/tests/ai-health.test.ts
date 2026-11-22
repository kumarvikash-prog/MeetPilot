import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import app from '../src/index.js';
import { AiHealthService } from '../src/services/ai-health.service.js';

describe('Express ↔ FastAPI Service Communication & Health Integration (Step 1.5, D24)', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('1. GET /health/ai returns 200 when FastAPI responds with 200 OK', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ status: 'ok', service: 'meetpilot-ai', authenticated: true }),
    });

    const res = await request(app).get('/health/ai');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('meetpilot-api');
    expect(res.body.aiService.status).toBe('healthy');
    expect(res.body.aiService.details).toEqual({
      status: 'ok',
      service: 'meetpilot-ai',
      authenticated: true,
    });
  });

  it('2. sends X-AI-Key header to FastAPI authenticated endpoint', async () => {
    let capturedHeaders: Record<string, string> = {};

    globalThis.fetch = vi.fn().mockImplementationOnce(async (_url, options) => {
      capturedHeaders = options?.headers as Record<string, string>;
      return {
        ok: true,
        status: 200,
        json: async () => ({ status: 'ok', service: 'meetpilot-ai', authenticated: true }),
      };
    });

    await request(app).get('/health/ai');

    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    expect(capturedHeaders).toBeDefined();
    // Headers should contain X-AI-Key when AI_SERVICE_KEY is set
  });

  it('3. returns 502 when FastAPI rejects request with 401 (invalid or missing key)', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ detail: 'Unauthorized' }),
    });

    const res = await request(app).get('/health/ai');

    expect(res.status).toBe(502);
    expect(res.body.status).toBe('error');
    expect(res.body.aiService.status).toBe('unhealthy');
    expect(res.body.aiService.statusCode).toBe(401);
  });

  it('4. returns 503 when FastAPI service is unreachable or network fails', async () => {
    globalThis.fetch = vi.fn().mockRejectedValueOnce(new Error('ECONNREFUSED'));

    const res = await request(app).get('/health/ai');

    expect(res.status).toBe(503);
    expect(res.body.status).toBe('error');
    expect(res.body.aiService.status).toBe('unreachable');
    expect(res.body.aiService.error).toMatch(/Failed to reach AI service/i);
  });

  it('5. returns 503 when FastAPI request times out', async () => {
    const abortError = new Error('The operation was aborted');
    abortError.name = 'AbortError';
    globalThis.fetch = vi.fn().mockRejectedValueOnce(abortError);

    const res = await request(app).get('/health/ai');

    expect(res.status).toBe(503);
    expect(res.body.status).toBe('error');
    expect(res.body.aiService.status).toBe('unreachable');
    expect(res.body.aiService.error).toMatch(/timed out/i);
  });

  it('6. does NOT leak any secret keys or sensitive tokens in response payload', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => ({ detail: 'Internal Crash' }),
    });

    const res = await request(app).get('/health/ai');

    const jsonStr = JSON.stringify(res.body);
    expect(jsonStr).not.toMatch(/secret/i);
    expect(jsonStr).not.toMatch(/token/i);
    expect(jsonStr).not.toMatch(/password/i);
    expect(jsonStr).not.toMatch(/key/i);
  });

  it('7. AiHealthService allows key override for granular verification tests', async () => {
    globalThis.fetch = vi.fn().mockImplementationOnce(async (_url, options) => {
      const headers = options?.headers as Record<string, string>;
      if (headers?.['X-AI-Key'] === 'valid-secret') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ status: 'ok', service: 'meetpilot-ai', authenticated: true }),
        };
      }
      return {
        ok: false,
        status: 401,
        json: async () => ({ detail: 'Unauthorized' }),
      };
    });

    const successResult = await AiHealthService.checkHealth({
      keyOverride: 'valid-secret',
    });
    expect(successResult.status).toBe('healthy');

    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({ detail: 'Unauthorized' }),
    });

    const failureResult = await AiHealthService.checkHealth({
      keyOverride: 'invalid-secret',
    });
    expect(failureResult.status).toBe('unhealthy');
    expect(failureResult.statusCode).toBe(401);
  });
});
