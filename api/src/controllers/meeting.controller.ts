import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { meetingService } from '../services/meeting.service.js';
import { assertPermission } from '../permissions.js';
import { AppError, ValidationError } from '../utils/errors.js';
import {
  meetingIdParamSchema,
  listMeetingsQuerySchema,
  renameMeetingSchema,
} from '../validators/meeting.validator.js';

function handleControllerError(err: unknown, next: NextFunction): void {
  if (err instanceof ZodError) {
    return next(new ValidationError(err.errors[0]?.message || 'Validation error'));
  }
  next(err);
}

export class MeetingController {
  static async uploadMeeting(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      assertPermission(req.teamRole!, 'meetings:upload');

      if (!req.file) {
        throw new AppError(400, 'MISSING_FILE', 'No file uploaded');
      }

      const result = await meetingService.createMeetingFromUpload({
        workspaceId: req.teamId!,
        userId: req.userId!,
        buffer: req.file.buffer,
        originalname: req.file.originalname,
        rawTitle: req.body?.title,
      });

      res.status(201).json(result);
    } catch (err) {
      handleControllerError(err, next);
    }
  }

  static async listMeetings(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      assertPermission(req.teamRole!, 'meetings:view');
      const query = listMeetingsQuerySchema.parse(req.query);
      const result = await meetingService.listMeetings(req.teamId!, query);

      res.status(200).json({
        meetings: result.meetings,
        total: result.total,
        limit: query.limit,
        offset: query.offset,
      });
    } catch (err) {
      handleControllerError(err, next);
    }
  }

  static async getMeeting(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      assertPermission(req.teamRole!, 'meetings:view');
      const { id } = meetingIdParamSchema.parse(req.params);
      const meeting = await meetingService.getMeetingById(req.teamId!, id);
      res.status(200).json({ meeting });
    } catch (err) {
      handleControllerError(err, next);
    }
  }

  static async renameMeeting(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      assertPermission(req.teamRole!, 'meetings:rename');
      const { id } = meetingIdParamSchema.parse(req.params);
      const { title } = renameMeetingSchema.parse(req.body);
      const meeting = await meetingService.renameMeeting(req.teamId!, id, title);
      res.status(200).json({ meeting });
    } catch (err) {
      handleControllerError(err, next);
    }
  }

  static async getMeetingTranscript(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      assertPermission(req.teamRole!, 'meetings:view');
      const { id } = meetingIdParamSchema.parse(req.params);
      const transcript = await meetingService.getMeetingTranscript(req.teamId!, id);
      res.status(200).json({ transcript });
    } catch (err) {
      handleControllerError(err, next);
    }
  }

  static async retryMeeting(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      assertPermission(req.teamRole!, 'meetings:retry');
      const { id } = meetingIdParamSchema.parse(req.params);
      const result = await meetingService.requeueFailedMeeting(req.teamId!, id);
      res.status(200).json(result);
    } catch (err) {
      handleControllerError(err, next);
    }
  }
}
