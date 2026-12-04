import { z } from 'zod';
import { dueDateSchema, taskPrioritySchema } from './task.validator.js';

export const actionItemIdParamSchema = z.object({
  id: z.string().uuid('Invalid action item ID format'),
});

export type ActionItemIdParam = z.infer<typeof actionItemIdParamSchema>;

export const updateActionItemSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Action item title cannot be empty')
      .max(500, 'Action item title cannot exceed 500 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .max(10000, 'Description cannot exceed 10000 characters')
      .nullable()
      .optional(),
    dueDate: dueDateSchema.nullable().optional(),
    priority: taskPrioritySchema.optional(),
    assignedUserId: z.string().uuid('Invalid assignee user ID').nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update',
  });

export type UpdateActionItemInput = z.infer<typeof updateActionItemSchema>;

export const convertActionItemSchema = z
  .object({
    assigneeUserId: z.string().uuid('Invalid assignee user ID').optional(),
  })
  .strict();

export type ConvertActionItemInput = z.infer<typeof convertActionItemSchema>;
