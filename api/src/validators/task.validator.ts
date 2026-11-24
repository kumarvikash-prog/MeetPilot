import { z } from 'zod';

export const taskStatusSchema = z.enum(['todo', 'in_progress', 'completed']);
export const taskPrioritySchema = z.enum(['low', 'medium', 'high']);
export const dueDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Due date must be in YYYY-MM-DD format');

export const taskIdParamSchema = z.object({
  id: z.string().uuid('Invalid task ID format'),
});

export type TaskIdParam = z.infer<typeof taskIdParamSchema>;

export const createTaskSchema = z
  .object({
    title: z
      .string({ required_error: 'Task title is required' })
      .trim()
      .min(1, 'Task title cannot be empty')
      .max(500, 'Task title cannot exceed 500 characters'),
    description: z
      .string()
      .trim()
      .max(10000, 'Description cannot exceed 10000 characters')
      .nullable()
      .optional(),
    assigneeUserId: z
      .string({ required_error: 'Assignee is required' })
      .uuid('Invalid assignee user ID'),
    status: taskStatusSchema.optional().default('todo'),
    priority: taskPrioritySchema.optional().default('medium'),
    dueDate: dueDateSchema.nullable().optional(),
  })
  .strict();

export type CreateTaskInput = z.infer<typeof createTaskSchema>;

export const updateTaskSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Task title cannot be empty')
      .max(500, 'Task title cannot exceed 500 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .max(10000, 'Description cannot exceed 10000 characters')
      .nullable()
      .optional(),
    assigneeUserId: z.string().uuid('Invalid assignee user ID').optional(),
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    dueDate: dueDateSchema.nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update',
  });

export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export const listTasksQuerySchema = z
  .object({
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    assignee: z.string().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .strict();

export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;
