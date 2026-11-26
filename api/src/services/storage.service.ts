import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { config } from '../config.js';
import { AppError } from '../utils/errors.js';

const R2_TIMEOUT_MS = 30_000;

function isTimeoutError(err: unknown): boolean {
  return err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
}

export class StorageService {
  private client: S3Client | null = null;

  constructor(customClient?: S3Client) {
    if (customClient) {
      this.client = customClient;
    }
  }

  // Lazy-initialize client so module loading doesn't throw if env vars aren't present yet
  private getClient(): S3Client {
    if (this.client) {
      return this.client;
    }

    if (
      !config.R2_ACCOUNT_ID ||
      !config.R2_ACCESS_KEY_ID ||
      !config.R2_SECRET_ACCESS_KEY ||
      !config.R2_BUCKET
    ) {
      throw new AppError(
        500,
        'STORAGE_CONFIG_ERROR',
        'R2 storage is not configured properly on the server.',
      );
    }

    this.client = new S3Client({
      endpoint: `https://${config.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      region: 'auto',
      credentials: {
        accessKeyId: config.R2_ACCESS_KEY_ID,
        secretAccessKey: config.R2_SECRET_ACCESS_KEY,
      },
    });

    return this.client;
  }

  getTranscriptKey(workspaceId: string, meetingId: string): string {
    return `workspaces/${workspaceId}/meetings/${meetingId}/original.txt`;
  }

  async uploadTranscript(
    workspaceId: string,
    meetingId: string,
    content: Buffer | string,
  ): Promise<string> {
    const key = this.getTranscriptKey(workspaceId, meetingId);
    const body = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf-8');

    try {
      const client = this.getClient();
      await client.send(
        new PutObjectCommand({
          Bucket: config.R2_BUCKET,
          Key: key,
          Body: body,
          ContentType: 'text/plain; charset=utf-8',
        }),
        { abortSignal: AbortSignal.timeout(R2_TIMEOUT_MS) },
      );
      return key;
    } catch (err: unknown) {
      if (err instanceof AppError) {
        throw err;
      }
      if (isTimeoutError(err)) {
        throw new AppError(504, 'STORAGE_TIMEOUT', 'Storage upload timed out');
      }
      const message = err instanceof Error ? err.message : 'Storage upload failed';
      throw new AppError(502, 'STORAGE_UPLOAD_ERROR', `Failed to upload transcript to storage: ${message}`);
    }
  }

  async deleteTranscript(workspaceId: string, meetingId: string): Promise<void> {
    const key = this.getTranscriptKey(workspaceId, meetingId);

    try {
      const client = this.getClient();
      await client.send(
        new DeleteObjectCommand({
          Bucket: config.R2_BUCKET,
          Key: key,
        }),
        { abortSignal: AbortSignal.timeout(R2_TIMEOUT_MS) },
      );
    } catch (err: unknown) {
      // Best-effort cleanup should not mask primary errors; log and return
      console.error(
        `Failed to delete transcript object (${key}):`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  async getTranscript(workspaceId: string, meetingId: string): Promise<string> {
    const key = this.getTranscriptKey(workspaceId, meetingId);

    try {
      const client = this.getClient();
      const response = await client.send(
        new GetObjectCommand({
          Bucket: config.R2_BUCKET,
          Key: key,
        }),
        { abortSignal: AbortSignal.timeout(R2_TIMEOUT_MS) },
      );

      if (!response.Body) {
        throw new AppError(404, 'STORAGE_OBJECT_NOT_FOUND', 'Transcript object body is empty or not found');
      }

      return await response.Body.transformToString('utf-8');
    } catch (err: unknown) {
      if (err instanceof AppError) {
        throw err;
      }
      if (isTimeoutError(err)) {
        throw new AppError(504, 'STORAGE_TIMEOUT', 'Storage fetch timed out');
      }
      const message = err instanceof Error ? err.message : 'Storage retrieval failed';
      throw new AppError(502, 'STORAGE_FETCH_ERROR', `Failed to fetch transcript from storage: ${message}`);
    }
  }

  setClient(client: S3Client | null): void {
    this.client = client;
  }
}

export const storageService = new StorageService();
