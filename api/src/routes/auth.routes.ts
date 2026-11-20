import { Router } from 'express';
import { AuthController } from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { validateOrigin } from '../middleware/origin.middleware.js';
import { authLimiter, refreshLimiter } from '../middleware/rate-limit.middleware.js';

export const authRouter = Router();

authRouter.post('/register', authLimiter, AuthController.register);
authRouter.post('/login', authLimiter, AuthController.login);
authRouter.post('/refresh', validateOrigin, refreshLimiter, AuthController.refresh);
authRouter.post('/logout', validateOrigin, AuthController.logout);
authRouter.get('/me', requireAuth, AuthController.me);
