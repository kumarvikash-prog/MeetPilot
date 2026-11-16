import express from 'express';

const app = express();
const port = process.env.PORT || 4000;

app.use(express.json());

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'meetpilot-api' });
});

if (process.env.NODE_ENV !== 'test') {
  app.listen(port, () => {
    console.log(`MeetPilot API listening on port ${port}`);
  });
}

export default app;
