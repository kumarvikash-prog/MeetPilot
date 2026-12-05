import { z } from 'zod';
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(__dirname, '../../.env') });

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),

  APP_BASE_URL: z.string().url({ message: 'APP_BASE_URL must be a valid URL' }),

  // Required in Step 1 for Neon connectivity
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  // Required for migrations; optional at runtime
  DATABASE_URL_DIRECT: z.string().optional(),

  // Required in Step 2 (auth) — at least 32 random bytes (D3)
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET must be at least 32 characters')
    .default(
      process.env.NODE_ENV === 'test'
        ? 'test-jwt-secret-must-be-at-least-32-bytes-long!!'
        : (process.env.JWT_SECRET as string),
    ),
  JWT_ACCESS_TTL_MINUTES: z.coerce.number().int().positive().default(15),
  REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(30),

  // Required in Phase 7 integration check; optional until then
  AI_SERVICE_URL: z.string().url().default('http://localhost:8000'),
  AI_SERVICE_KEY: z.string().optional(),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(120_000),

  // Required in Step 4 (R2 uploads); optional until then
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET: z.string().optional(),

  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(5_242_880),
  MAX_TRANSCRIPT_TOKENS: z.coerce.number().int().positive().default(100_000),
  SIMILARITY_THRESHOLD: z.coerce.number().min(0).max(1).default(0.60),
});

const result = schema.safeParse(process.env);

if (!result.success) {
  const lines = result.error.errors.map(
    (e) => `  ${e.path.join('.')}: ${e.message}`,
  );
  // Never print the raw env value — only the variable name and what's wrong
  console.error('Missing or invalid environment variables:\n' + lines.join('\n'));
  process.exit(1);
}

export const config = result.data;
export type Config = typeof config;
