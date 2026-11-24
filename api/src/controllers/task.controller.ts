import type { Request, Response, NextFunction } from 'express';
import { TaskService } from '../services/task.service.js';
import {
  createTaskSchema,
  updateTaskSchema,
  listTasksQuerySchema,
  taskIdParamSchema,
} from '../validators/task.validator.js';
import { ValidationError } from '../utils/errors.js';
import { ZodError } from 'zod';

export class TaskController {
  static async createTask(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = createTaskSchema.parse(req.body);
      const task = await TaskService.createTask(
        req.teamId!,
        req.userId!,
        req.teamRole!,
        input,
      );
      res.status(201).json({ task });
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }

  static async getTask(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = taskIdParamSchema.parse(req.params);
      const task = await TaskService.getTaskById(
        req.teamId!,
        req.userId!,
        req.teamRole!,
        id,
      );
      res.status(200).json({ task });
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }

  static async listTasks(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = listTasksQuerySchema.parse(req.query);
      const result = await TaskService.listTasks(
        req.teamId!,
        req.userId!,
        req.teamRole!,
        query,
      );
      res.status(200).json({
        tasks: result.tasks,
        total: result.total,
        limit: query.limit,
        offset: query.offset,
      });
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }

  static async updateTask(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = taskIdParamSchema.parse(req.params);
      const input = updateTaskSchema.parse(req.body);
      const task = await TaskService.updateTask(
        req.teamId!,
        req.userId!,
        req.teamRole!,
        id,
        input,
      );
      res.status(200).json({ task });
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }

  static async deleteTask(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = taskIdParamSchema.parse(req.params);
      await TaskService.deleteTask(
        req.teamId!,
        req.userId!,
        req.teamRole!,
        id,
      );
      res.status(200).json({ status: 'ok', id });
    } catch (err) {
      if (err instanceof ZodError) {
        return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
      }
      next(err);
    }
  }
}
