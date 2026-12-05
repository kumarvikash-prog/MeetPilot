import './config.js'; // Fail fast: validates all required env vars before anything else
import path from 'path';
import fs from 'fs';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { authRouter } from './routes/auth.routes.js';
import { teamRouter } from './routes/team.routes.js';
import { invitationRouter } from './routes/invitation.routes.js';
import { taskRouter } from './routes/task.routes.js';
import { meetingRouter } from './routes/meeting.routes.js';
import { actionItemRouter } from './routes/action-item.routes.js';
import { askRouter } from './routes/ask.routes.js';
import { overviewRouter } from './routes/overview.routes.js';
import { AiHealthService } from './services/ai-health.service.js';
import { jobWorker } from './services/worker.service.js';
import { AppError, AlreadyInTeamError, formatErrorResponse } from './utils/errors.js';

// Resolved safely from the compiled application location (works from api/dist and api/src)
const clientDistPath = path.resolve(__dirname, '../../web/dist');
const indexPath = path.join(clientDistPath, 'index.html');

const app = express();

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'"],
        fontSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        upgradeInsecureRequests: [],
      },
    },
  }),
);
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

// Downstream AI Service health integration (Step 1.5, Decision D24)
app.get('/health/ai', async (_req, res) => {
  const result = await AiHealthService.checkHealth();
  const httpStatus = result.status === 'healthy' ? 200 : result.status === 'unreachable' ? 503 : 502;
  res.status(httpStatus).json({
    status: result.status === 'healthy' ? 'ok' : 'error',
    service: 'meetpilot-api',
    aiService: result,
  });
});

app.get('/api/health/ai', async (_req, res) => {
  const result = await AiHealthService.checkHealth();
  const httpStatus = result.status === 'healthy' ? 200 : result.status === 'unreachable' ? 503 : 502;
  res.status(httpStatus).json({
    status: result.status === 'healthy' ? 'ok' : 'error',
    service: 'meetpilot-api',
    aiService: result,
  });
});

// Authentication routes (Step 2, Order 1)
app.use('/api/v1/auth', authRouter);

// Team & Invitation routes (Step 2R, Phase 2)
app.use('/api/v1/team', teamRouter);
app.use('/api/v1/invitations', invitationRouter);

// Task routes (Step 3, Order 2)
app.use('/api/v1/tasks', taskRouter);

// Meeting routes (Step 4, Order 3)
app.use('/api/v1/meetings', meetingRouter);

// Action item review routes (Step 6.1)
app.use('/api/v1/action-items', actionItemRouter);

// Ask Meetings routes (Step 7.2)
app.use('/api/v1/ask', askRouter);

// Overview routes
app.use('/api/v1/overview', overviewRouter);

// Unknown API routes must return 404 JSON, never the SPA HTML
app.all(['/api', '/api/*'], (_req: Request, res: Response) => {
  res.status(404).json(formatErrorResponse('NOT_FOUND', 'API endpoint not found'));
});

// Serve static assets from the React production build if present
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
}

// SPA fallback: any other GET request serves index.html for client-side routing
app.get('*', (_req: Request, res: Response, next: NextFunction) => {
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    next();
  }
});

// Catch-all 404 for unmatched non-GET requests or missing frontend build
app.use((_req: Request, res: Response) => {
  res.status(404).json(formatErrorResponse('NOT_FOUND', 'Not found'));
});

// Standardized error handler
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof AlreadyInTeamError) {
    res.status(err.statusCode).json(
      formatErrorResponse(err.code, err.message, {
        canReplace: err.canReplace,
        teamName: err.teamName,
      }),
    );
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json(formatErrorResponse(err.code, err.message));
    return;
  }

  // Never log secret payloads or internal credentials
  console.error('Unhandled server error:', err instanceof Error ? err.message : String(err));
  res.status(500).json(formatErrorResponse('INTERNAL_SERVER_ERROR', 'Internal server error'));
});

if (config.NODE_ENV !== 'test') {
  const server = app.listen(config.PORT, '0.0.0.0', () => {
    console.log(`MeetPilot API listening on port ${config.PORT}`);
    void jobWorker.start();
  });

  const shutdown = () => {
    void jobWorker.stop().finally(() => {
      server.close(() => process.exit(0));
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

export default app;
