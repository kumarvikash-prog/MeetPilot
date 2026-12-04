import { z } from 'zod';

export const askQuestionSchema = z
  .object({
    question: z
      .string()
      .trim()
      .min(1, 'Question cannot be empty')
      .max(500, 'Question cannot exceed 500 characters'),
    meetingId: z.string().uuid('Invalid meeting ID format').optional(),
  })
  .strict();

export type AskQuestionInput = z.infer<typeof askQuestionSchema>;
