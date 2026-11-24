import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware.js';
import { requireTeam } from '../middleware/tenant.middleware.js';
import { TaskController } from '../controllers/task.controller.js';

export const taskRouter = Router();

// Enforce requireAuth followed by requireTeam on all task routes
taskRouter.use(requireAuth, requireTeam);

taskRouter.post('/', TaskController.createTask);
taskRouter.get('/', TaskController.listTasks);
taskRouter.get('/:id', TaskController.getTask);
taskRouter.patch('/:id', TaskController.updateTask);
taskRouter.delete('/:id', TaskController.deleteTask);
