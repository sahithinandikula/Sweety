import express from 'express';
import { createCare } from './care.js';
import { createReports } from './reports.js';
import { createReadings } from './readings.js';
import cookieParser from 'cookie-parser';
import { createAuth } from './auth.js';

export function createApp(options) {
  const app = express();
  app.disable('x-powered-by');
  if (options.secureCookies) {
    app.use((req, res, next) => {
      res.set({
        'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Strict-Transport-Security': 'max-age=31536000'
      });
      if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('Sec-Fetch-Site') === 'cross-site') {
        return res.status(403).json({ message: 'Open Sweety directly to continue.' });
      }
      next();
    });
  }
  app.use(express.json({ limit: '16kb' }));
  app.use(cookieParser());
  const auth = createAuth(options);
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api/auth', auth.router);
  app.use('/api/care', auth.requireUser, createCare(options));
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
