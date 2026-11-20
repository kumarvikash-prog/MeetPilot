import './config.js'; // Fail fast: validates all required env vars before anything else
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { authRouter } from './routes/auth.routes.js';
import { workspaceRouter, invitationRouter } from './routes/workspace.routes.js';
import { AppError, formatErrorResponse } from './utils/errors.js';

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: config.APP_BASE_URL,
    credentials: true,
  }),
);
app.use(cookieParser());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'meetpilot-api' });
});

app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'meetpilot-api' });
});

// Authentication routes (Step 2, Order 1)
app.use('/api/v1/auth', authRouter);

// Workspace & Invitation routes (Step 2, Order 3)
app.use('/api/v1/workspaces', workspaceRouter);
app.use('/api/v1/invitations', invitationRouter);

// Standardized error handler
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json(formatErrorResponse(err.code, err.message));
    return;
  }

  // Never log secret payloads or internal credentials
  console.error('Unhandled server error:', err instanceof Error ? err.message : String(err));
  res.status(500).json(formatErrorResponse('INTERNAL_SERVER_ERROR', 'Internal server error'));
});

if (config.NODE_ENV !== 'test') {
  app.listen(config.PORT, () => {
    console.log(`MeetPilot API listening on port ${config.PORT}`);
  });
}

export default app;
