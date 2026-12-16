import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import pg from 'pg';
import { createApp } from '../src/app.js';

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith('_test')) {
  throw new Error('Set TEST_DATABASE_URL to a separate database whose name ends in _test.');
}
const db = new pg.Pool({ connectionString: url });
const secret = randomUUID();
const app = createApp({ db, secret, secureCookies: false });
const api = request(app);
const email = 'auth-' + randomUUID() + '@example.test';
const account = { name: 'Sam', email, password: 'test passphrase' };
const path = '/api/auth';

beforeAll(async () => {
  const { rows: [row] } = await db.query('SELECT current_database() AS name');
  expect(row.name.endsWith('_test')).toBe(true);
  if (process.env.DATABASE_URL) expect('/' + row.name).not.toBe(new URL(process.env.DATABASE_URL).pathname);
});
afterAll(async () => {
  try { await db.query('DELETE FROM users WHERE lower(email) = $1', [email]); }
  finally { await db.end(); }
});

describe('authentication', () => {
  it('blocks cross-site changes in production and restricts embedding', async () => {
    const production = request(createApp({ db, secret, secureCookies: true }));
    await production.post(path + '/logout').set('Sec-Fetch-Site', 'cross-site').expect(403);
    await production.post(path + '/logout').set('Sec-Fetch-Site', 'same-origin')
      .expect('Content-Security-Policy', /frame-ancestors 'none'/)
      .expect('X-Content-Type-Options', 'nosniff').expect(204);
  });

  it('registers, persists a hash, restores a session, logs out and logs back in', async () => {
    const browser = request.agent(app);
    const register = await browser.post(path + '/register')
      .send({ ...account, name: ' Sam ', email: email.toUpperCase() }).expect(201);
    const user = { id: expect.any(Number), name: 'Sam', email };
    expect(register.body).toEqual({ user });
    const cookie = register.headers['set-cookie'][0];
    for (const flag of ['HttpOnly', 'SameSite=Lax', 'Path=/', 'Max-Age=604800']) expect(cookie).toContain(flag);
    const { rows: [saved] } = await db.query('SELECT password_hash FROM users WHERE email = $1', [email]);
    expect(await bcrypt.compare(account.password, saved.password_hash)).toBe(true);
    expect(saved.password_hash).not.toBe(account.password);
    expect((await browser.get(path + '/me').expect(200)).body).toEqual({ user });

    await browser.post(path + '/logout').expect(204);
    await browser.get(path + '/me').expect(401);
    await browser.post(path + '/login').send({ email: email.toUpperCase(), password: account.password }).expect(200);
    expect((await browser.get(path + '/me').expect(200)).body).toEqual({ user });
    await api.post(path + '/register').send({ ...account, email: email.toUpperCase() }).expect(409);
    const wrong = await api.post(path + '/login').send({ email, password: 'incorrect' }).expect(401);
    const absent = await api.post(path + '/login').send({ email: 'missing@example.test', password: 'incorrect' }).expect(401);
    expect(wrong.body).toEqual(absent.body);

    const production = request(createApp({ db, secret, secureCookies: true }));
    const login = await production.post(path + '/login').send(account).expect(200);
    expect(login.headers['set-cookie'][0]).toContain('Secure');
  }, 20_000);

  it.each([
    ['empty name', { name: ' ' }],
    ['invalid email', { email: 'broken' }],
    ['short password', { password: 'short' }],
    ['password beyond bcrypt byte limit', { password: 'é'.repeat(37) }]
  ])('rejects %s', async (_label, invalid) => {
    await api.post(path + '/register').send({ ...account, ...invalid }).expect(400);
  });

  it('rejects a missing or invalid session cookie', async () => {
    await api.get(path + '/me').expect(401);
    await api.get(path + '/me').set('Cookie', 'sweety_session=invalid').expect(401);
  });
});
