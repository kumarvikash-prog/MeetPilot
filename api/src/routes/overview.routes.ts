import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireTeam } from '../middleware/tenant.middleware.js';
import { OverviewController } from '../controllers/overview.controller.js';

export const overviewRouter = Router();

overviewRouter.use(requireAuth, requireTeam);
overviewRouter.get('/', OverviewController.getOverview);
