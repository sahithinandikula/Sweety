import pg from 'pg';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';

if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL before starting the server.');
const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const port = Number(process.env.PORT || 3001);
const app = createApp({ db, secret: process.env.JWT_SECRET, secureCookies: process.env.NODE_ENV === 'production' });
await db.query('SELECT 1');
if (process.env.NODE_ENV === 'production') {
  const dist = fileURLToPath(new URL('../../client/dist/', import.meta.url));
  app.use('/api', (_req, res) => res.status(404).json({ message: 'Endpoint not found.' }));
  app.use(express.static(dist));
  app.get(['/', '/login', '/register', '/reports', '/care'], (_req, res) => {
    res.sendFile('index.html', { root: dist });
  });
}
const server = app.listen(port, () => console.log('Sweety API listening on port', server.address().port));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(() => db.end()));
}
