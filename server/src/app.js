import express from 'express';
import { createReports } from './reports.js';
import { createReadings } from './readings.js';
import cookieParser from 'cookie-parser';
import { createAuth } from './auth.js';

export function createApp(options) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));
  app.use(cookieParser());
  const auth = createAuth(options);
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api/auth', auth.router);
  app.use('/api/reports', auth.requireUser, createReports(options));
  app.use('/api/readings', auth.requireUser, createReadings(options));
  app.use((error, _req, res, _next) => {
    if (error.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ message: 'Request is too large.' });
    console.error('Request failed:', error.code ?? error.name);
    res.status(500).json({ message: 'Something went wrong.' });
  });
  return app;
}
