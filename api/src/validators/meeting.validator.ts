import path from 'node:path';
import { z } from 'zod';
import { config } from '../config.js';
import { AppError } from '../utils/errors.js';

export const meetingIdParamSchema = z.object({
  id: z.string().uuid('Invalid meeting ID format'),
});

export const listMeetingsQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .strict();

export type ListMeetingsQuery = z.infer<typeof listMeetingsQuerySchema>;

export const renameMeetingSchema = z
  .object({
    title: z
      .string({ required_error: 'Meeting title is required' })
      .trim()
      .min(1, 'Meeting title cannot be empty')
      .max(255, 'Meeting title cannot exceed 255 characters'),
  })
  .strict();

export type RenameMeetingInput = z.infer<typeof renameMeetingSchema>;

export interface ValidatedTranscript {
  text: string;
  estimatedTokens: number;
}

export function validateUploadedTranscript(
  buffer: Buffer | undefined,
  originalname: string | undefined,
): ValidatedTranscript {
  if (!buffer) {
    throw new AppError(400, 'MISSING_FILE', 'No file uploaded');
  }

  if (!originalname) {
    throw new AppError(400, 'INVALID_FILE_TYPE', 'Missing file name');
  }

  const ext = path.extname(originalname).toLowerCase();
  if (ext !== '.txt') {
    throw new AppError(400, 'INVALID_FILE_TYPE', 'Only .txt files are supported');
  }

  if (buffer.length === 0) {
    throw new AppError(400, 'EMPTY_FILE', 'File is empty');
  }

  if (buffer.length > config.MAX_UPLOAD_BYTES) {
    throw new AppError(
      400,
      'FILE_TOO_LARGE',
      `File exceeds maximum allowed size of ${config.MAX_UPLOAD_BYTES} bytes`,
    );
  }

  let text: string;
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    text = decoder.decode(buffer);
  } catch {
    throw new AppError(400, 'INVALID_FILE_ENCODING', 'File must be valid UTF-8 text');
  }

  // Check for NUL bytes, which indicate renamed binary files
  if (text.includes('\0') || buffer.includes(0)) {
    throw new AppError(
      400,
      'INVALID_FILE_CONTENT',
      'File must be valid UTF-8 text with no NUL bytes',
    );
  }

  // D15: Cheap estimate of tokens (characters / 3)
  const estimatedTokens = Math.ceil(text.length / 3);
  if (estimatedTokens > config.MAX_TRANSCRIPT_TOKENS) {
    throw new AppError(
      400,
      'TRANSCRIPT_TOO_LONG',
      `Transcript exceeds maximum allowed limit of ${config.MAX_TRANSCRIPT_TOKENS} tokens (estimated ${estimatedTokens} tokens)`,
    );
  }

  return { text, estimatedTokens };
}

export function resolveMeetingTitle(rawTitle: unknown, originalname: string): string {
  if (typeof rawTitle === 'string' && rawTitle.trim().length > 0) {
    return rawTitle.trim().slice(0, 255);
  }
  const ext = path.extname(originalname);
  const base = path.basename(originalname, ext).trim();
  return (base || 'Untitled Meeting').slice(0, 255);
}
