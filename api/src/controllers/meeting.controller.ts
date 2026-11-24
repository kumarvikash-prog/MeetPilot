import type { Request, Response, NextFunction } from 'express';
import { meetingService } from '../services/meeting.service.js';
import { assertPermission } from '../permissions.js';
import { AppError } from '../utils/errors.js';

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
      next(err);
    }
  }
}
