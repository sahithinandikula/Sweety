import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import pg from 'pg';
import request from 'supertest';
import { createApp } from '../src/app.js';

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith('_test') ||
    (process.env.DATABASE_URL && new URL(url).pathname === new URL(process.env.DATABASE_URL).pathname)) {
  throw new Error('Use a separate TEST_DATABASE_URL ending in _test.');
}
const db = new pg.Pool({ connectionString: url });
const app = createApp({
  db, secret: randomUUID(), secureCookies: false,
  now: () => new Date('2026-03-01T20:00:00Z')
});
const owner = request.agent(app);
const other = request.agent(app);
const users = [];
const path = '/api/readings';
const slots = ['Morning (fasting)', 'After breakfast', 'After lunch', 'After dinner'];
const base = { date: '2024-02-29', slot: slots[0], value: 100 };
const add = (changes = {}) => owner.post(path).send({ ...base, ...changes });

beforeAll(async () => {
  for (const agent of [owner, other]) {
    const account = { name: 'Tester', email: randomUUID() + '@example.test', password: 'test passphrase' };
    const response = await agent.post('/api/auth/register').send(account).expect(201);
    users.push(response.body.user.id);
  }
});
beforeEach(() => db.query('DELETE FROM readings WHERE user_id = ANY($1::integer[])', [users]));
afterAll(async () => {
  try { await db.query('DELETE FROM users WHERE id = ANY($1::integer[])', [users]); }
  finally { await db.end(); }
});

it('creates, reads, edits, and deletes a reading with an unchanged calendar date', async () => {
  const { body: { reading } } = await add({ value: '40' }).expect(201);
  expect(reading).toEqual({ ...base, value: 40, id: expect.any(Number) });
  const item = path + '/' + reading.id;
  await owner.get(item).expect(200, { reading });
  const changed = { ...base, date: '2024-03-01', value: 600, slot: slots[2] };
  await owner.put(item).send(changed).expect(200, { reading: { ...changed, id: reading.id } });
  await owner.delete(item).expect(204);
  await owner.get(item).expect(404);
  await owner.delete(item).expect(404);
});

it.each([undefined, null, '', '   '])('rejects an empty value (%j)', async value => {
  await add({ value }).expect(400, { message: 'Please enter a glucose value.' });
});
it.each([39, 601, 100.5, '90.2', 'abc', true, [], {}])('rejects an invalid value (%j)', async value => {
  await add({ value }).expect(400, { message: 'Value must be between 40 and 600 mg/dl.' });
});
it.each(['2026-02-30', '2025-02-29', '2024-2-29', '0000-01-01', '2024-13-01', '2024-02-00'])(
  'rejects invalid date %s', async date => {
    await add({ date }).expect(400, { message: 'Enter a valid date in YYYY-MM-DD format.' });
  }
);
it('rejects an unknown slot or timezone', async () => {
  await add({ slot: 'Snack' }).expect(400, { message: 'Select a valid reading slot.' });
  await add().set('X-Timezone', 'Invalid/Zone').expect(400, { message: 'Enter a valid timezone.' });
});
it('evaluates the future-date boundary in the submitted timezone or Kolkata by default', async () => {
  await add({ date: '2026-03-02' }).set('X-Timezone', 'America/New_York')
    .expect(400, { message: 'Date cannot be in the future.' });
  await add({ date: '2026-03-02' }).expect(201);
  await add({ date: '2026-03-03' }).expect(400, { message: 'Date cannot be in the future.' });
});
it.each(slots)('uses the correct duplicate message for %s', async slot => {
  await add({ slot }).expect(201);
  const article = slot === slots[0] ? 'a' : 'an';
  await add({ slot }).expect(409, { message: `You already have ${article} ${slot} reading for this date.` });
});
it('checks the daily limit first and excludes the edited record', async () => {
  const { body: { reading } } = await add().expect(201);
  for (const slot of slots.slice(1)) await add({ slot }).expect(201);
  await add().expect(409, { message: 'You can add only 4 readings per day.' });
  const item = path + '/' + reading.id;
  await owner.put(item).send({ ...base, value: 110 }).expect(200);
  await owner.put(item).send({ ...base, slot: slots[1] }).expect(409, {
    message: 'You already have an After breakfast reading for this date.'
  });
  const elsewhere = await add({ date: '2024-02-28' }).expect(201);
  await owner.put(path + '/' + elsewhere.body.reading.id).send(base)
    .expect(409, { message: 'You can add only 4 readings per day.' });
  const saved = await owner.get(path + '/' + elsewhere.body.reading.id).expect(200);
  expect(saved.body.reading.date).toBe('2024-02-28');
});
it('serializes concurrent requests for the fourth slot', async () => {
  for (const slot of slots.slice(0, 3)) await add({ slot }).expect(201);
  const pair = await Promise.all([add({ slot: slots[3] }), add({ slot: slots[3] })]);
  expect(pair.map(result => result.status).sort()).toEqual([201, 409]);
  expect(pair.find(result => result.status === 409).body.message).toBe('You can add only 4 readings per day.');
});
it('scopes every operation to the signed-in patient', async () => {
  const { body: { reading } } = await add().expect(201);
  const item = path + '/' + reading.id;
  for (const method of ['get', 'put', 'delete']) {
    await other[method](item).expect(404, { message: 'Reading not found.' });
  }
  await other.get(path).expect(200, { readings: [], page: 1, limit: 20, hasMore: false });
  await other.post(path).send({ ...base, user_id: users[0] }).expect(201);
  expect((await owner.get(path)).body.readings).toEqual([reading]);
  for (const [method, route] of [['get', path], ['post', path], ['get', item], ['put', item], ['delete', item]]) {
    await request(app)[method](route).expect(401);
  }
});
it('paginates in a stable newest-first order and validates pagination', async () => {
  const a = (await add().expect(201)).body.reading;
  const b = (await add({ slot: slots[1] }).expect(201)).body.reading;
  const c = (await add({ date: '2024-03-01' }).expect(201)).body.reading;
  await owner.get(path + '?page=1&limit=2').expect(200, { readings: [c, b], page: 1, limit: 2, hasMore: true });
  await owner.get(path + '?page=2&limit=2').expect(200, { readings: [a], page: 2, limit: 2, hasMore: false });
  for (const query of ['page=0', 'page=1.5', 'limit=0', 'limit=101']) await owner.get(path + '?' + query).expect(400);
});

const plan = { date: '2026-03-02', revision: 0, goals: { protein: 60, afterMeal: 170 },
  intake: { protein: 22.5 }, reminders: [{ type: 'Pills', time: '08:00' }], completed: ['Pills@08:00'] };

it('isolates care plans, rejects stale edits and resets only daily fields across midnight', async () => {
  const route = '/api/care';
  await request(app).get(route).expect(401);
  await other.put(route + '?account=' + users[0]).send(plan).expect(401);
  const saved = { ...plan, revision: 1 };
  await owner.put(route).send(plan).expect(200, saved);
  await owner.put(route).send({ ...plan, completed: [] }).expect(409);
  await owner.get(route).expect(200, saved);
  await other.get(route).expect(200, { date: plan.date, revision: 0, goals: {}, intake: {}, reminders: [], completed: [] });
  await owner.get(route).set('X-Timezone', 'UTC').expect(200, {
    ...saved, date: '2026-03-01', intake: {}, completed: []
  });
  await owner.put(route).send({ ...saved, intake: { vitaminB12: 2.4 } }).expect(200);
  await owner.get(route).set('X-Timezone', 'Invalid').expect(400);
});

it.each([{ intake: { protein: -1 } }, { intake: { vitaminC: '1' } }, { goals: { water: 0 } },
  { goals: { fasting: 55 } }, { completed: ['Water@09:00'] }, { date: '2026-02-30' },
  { reminders: [...plan.reminders, ...plan.reminders] }, { reminders: [{ type: 'Water', time: '24:00' }] }
])('rejects invalid plan fields %j', async changes => {
  await owner.put('/api/care').send({ ...plan, ...changes }).expect(400);
});
