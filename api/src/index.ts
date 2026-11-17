import './config.js'; // Fail fast: validates all required env vars before anything else
import express from 'express';
import { config } from './config.js';

const app = express();

app.use(express.json());

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'meetpilot-api' });
});

app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'meetpilot-api' });
});

if (config.NODE_ENV !== 'test') {
  app.listen(config.PORT, () => {
    console.log(`MeetPilot API listening on port ${config.PORT}`);
  });
}

export default app;
