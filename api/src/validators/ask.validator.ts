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

export const askHistoryIdParamSchema = z.object({
  id: z.string().uuid('Invalid history entry ID format'),
});

export const listAskHistoryQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .strict();

export type ListAskHistoryQuery = z.infer<typeof listAskHistoryQuerySchema>;
