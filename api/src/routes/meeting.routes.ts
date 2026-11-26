import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireTeam } from '../middleware/tenant.middleware.js';
import { uploadLimiter } from '../middleware/rate-limit.middleware.js';
import { config } from '../config.js';
import { AppError } from '../utils/errors.js';
import { MeetingController } from '../controllers/meeting.controller.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: config.MAX_UPLOAD_BYTES,
  },
});

export const meetingRouter = Router();

// Enforce requireAuth followed by requireTeam on all meeting routes
meetingRouter.use(requireAuth, requireTeam);

meetingRouter.post(
  '/',
  uploadLimiter,
  (req, res, next) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(
            new AppError(
              400,
              'FILE_TOO_LARGE',
              `File exceeds maximum allowed size of ${config.MAX_UPLOAD_BYTES} bytes`,
            ),
          );
        }
        return next(new AppError(400, 'UPLOAD_ERROR', err.message));
      } else if (err) {
        return next(err);
      }
      next();
    });
  },
  MeetingController.uploadMeeting,
);

meetingRouter.get('/', MeetingController.listMeetings);
meetingRouter.get('/:id', MeetingController.getMeeting);
meetingRouter.patch('/:id', MeetingController.renameMeeting);
meetingRouter.get('/:id/transcript', MeetingController.getMeetingTranscript);
meetingRouter.post('/:id/retry', MeetingController.retryMeeting);
