import { config } from '../config.js';

export interface AiHealthResult {
  status: 'healthy' | 'unhealthy' | 'unreachable';
  statusCode?: number;
  details?: unknown;
  error?: string;
}

export class AiHealthService {
  /**
   * Health check communicating with the FastAPI AI service.
   * Authenticates using the shared X-AI-Key header per Decision D24.
   */
  static async checkHealth(options?: {
    serviceUrl?: string;
    keyOverride?: string | null;
    endpoint?: string;
    timeoutMs?: number;
  }): Promise<AiHealthResult> {
    const serviceUrl = options?.serviceUrl ?? config.AI_SERVICE_URL;
    const apiKey = options?.keyOverride !== undefined ? options.keyOverride : config.AI_SERVICE_KEY;
    const endpoint = options?.endpoint ?? '/health/verify';
    const timeoutMs = options?.timeoutMs ?? 5000;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const headers: Record<string, string> = {};
      if (apiKey) {
        headers['X-AI-Key'] = apiKey;
      }

      const cleanServiceUrl = serviceUrl.replace(/\/$/, '');
      const response = await fetch(`${cleanServiceUrl}${endpoint}`, {
        headers,
        signal: controller.signal,
      });

      if (!response.ok) {
        return {
          status: 'unhealthy',
          statusCode: response.status,
          error: `AI service returned HTTP ${response.status}`,
        };
      }

      const data = await response.json();
      return {
        status: 'healthy',
        statusCode: response.status,
        details: data,
      };
    } catch (err: unknown) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      return {
        status: 'unreachable',
        error: isAbort ? 'AI service request timed out' : 'Failed to reach AI service',
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}
