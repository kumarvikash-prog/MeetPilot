import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireTeam } from '../middleware/tenant.middleware.js';
import { askLimiter } from '../middleware/rate-limit.middleware.js';
import { AskController } from '../controllers/ask.controller.js';

export const askRouter = Router();

askRouter.use(requireAuth, requireTeam);

askRouter.post('/', askLimiter, AskController.askQuestion);
