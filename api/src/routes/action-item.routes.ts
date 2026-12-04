import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireTeam } from '../middleware/tenant.middleware.js';
import { ActionItemController } from '../controllers/action-item.controller.js';

export const actionItemRouter = Router();

actionItemRouter.use(requireAuth, requireTeam);

actionItemRouter.patch('/:id', ActionItemController.updateActionItem);
actionItemRouter.post('/:id/approve', ActionItemController.approveActionItem);
actionItemRouter.post('/:id/reject', ActionItemController.rejectActionItem);
actionItemRouter.post('/:id/reopen', ActionItemController.reopenActionItem);
actionItemRouter.post('/:id/convert', ActionItemController.convertActionItem);
