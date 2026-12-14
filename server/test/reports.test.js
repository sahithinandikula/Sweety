import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import pg from 'pg';
import request from 'supertest';
import { createApp } from '../src/app.js';

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith('_test') ||
    (process.env.DATABASE_URL && new URL(url).pathname === new URL(process.env.DATABASE_URL).pathname)) {
  throw new Error('Use a separate TEST_DATABASE_URL ending in _test.');
}
const db = new pg.Pool({ connectionString: url });
const app = createApp({ db, secret: randomUUID(), secureCookies: false });
const patient = request.agent(app);
const other = request.agent(app);
const ids = [];
const report = (type, date) => patient.get('/api/reports').query({ type, date });
const morning = 'Morning (fasting)';
const dinner = 'After dinner';

beforeAll(async () => {
  for (const agent of [patient, other]) {
    const result = await agent.post('/api/auth/register').send({
      email: randomUUID() + '@example.test', name: 'Report tester', password: 'test passphrase'
    }).expect(201);
    ids.push(result.body.user.id);
  }
  for (const [user, date, slot, value] of [
    [ids[0], '2023-12-31', morning, 500],
    [ids[0], '2024-01-01', morning, 70],
    [ids[0], '2024-01-31', morning, 110],
    [ids[0], '2024-02-01', morning, 90],
    [ids[0], '2024-02-10', dinner, 121],
    [ids[0], '2024-02-10', morning, 100],
    [ids[0], '2024-02-11', morning, 180],
    [ids[1], '2024-02-10', morning, 600]
  ]) {
    await db.query('INSERT INTO readings (user_id, date, slot, value) VALUES ($1,$2,$3,$4)',
      [user, date, slot, value]);
  }
});
afterAll(async () => {
  try { await db.query('DELETE FROM users WHERE id = ANY($1::integer[])', [ids]); }
  finally { await db.end(); }
});

it('lists only the patient’s daily readings in slot order', async () => {
  const { body } = await report('daily', '2024-02-10').expect(200);
  expect(body.stats).toEqual({ count: 2, lowest: 100, highest: 121, average: '110.5' });
  expect(body.readings.map(({ date, slot, value }) => [date, slot, value])).toEqual([
    ['2024-02-10', morning, 100], ['2024-02-10', dinner, 121]
  ]);
});
it('includes the first and selected dates and excludes later readings', async () => {
  const { body } = await report('month-to-date', '2024-02-10').expect(200);
  expect(body.stats).toEqual({ count: 3, lowest: 90, highest: 121, average: '103.7' });
});
it('includes both boundaries of the whole previous month', async () => {
  const { body } = await report('monthly', '2024-02-10').expect(200);
  expect(body.stats).toEqual({ count: 2, lowest: 70, highest: 110, average: '90.0' });
});
it.each(['daily', 'monthly', 'month-to-date'])('returns a friendly empty %s report', async type => {
  const { body } = await report(type, '2022-03-15').expect(200);
  expect(body.stats).toEqual({ count: 0, lowest: null, highest: null, average: null });
  expect(body.readings).toEqual([]);
  expect(body.message).toBe('No readings recorded for this period yet.');
});
it('requires login and rejects invalid query parameters', async () => {
  await request(app).get('/api/reports?type=daily&date=2024-02-10').expect(401);
  await report('yearly', '2024-02-10').expect(400);
  await report('daily', '2026-02-30').expect(400);
  await patient.get('/api/reports?type=daily').expect(400);
});
