import express from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

const cookieName = 'sweety_session';
const sessionSeconds = 7 * 24 * 60 * 60;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const text = value => typeof value === 'string' ? value.trim() : '';
const publicUser = ({ id, name, email }) => ({ id, name, email });

export function createAuth({ db, secret, secureCookies }) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) {
    throw new Error('JWT_SECRET must be at least 32 bytes.');
  }

  const router = express.Router();
  const cookie = { httpOnly: true, sameSite: 'lax', secure: secureCookies, path: '/' };

  function startSession(res, user, status) {
    const token = jwt.sign({}, secret, {
      algorithm: 'HS256', subject: String(user.id), expiresIn: sessionSeconds
    });
    res.cookie(cookieName, token, { ...cookie, maxAge: sessionSeconds * 1000 });
    return res.status(status).json({ user: publicUser(user) });
  }

  function requireUser(req, res, next) {
    try {
      const claims = jwt.verify(req.cookies[cookieName], secret, { algorithms: ['HS256'] });
      req.userId = Number(claims.sub);
      if (!Number.isSafeInteger(req.userId) || req.userId < 1) throw new Error();
    } catch {
      return res.status(401).json({ message: 'Please log in.' });
    }
    next();
  }

  router.post('/register', async (req, res) => {
    const name = text(req.body?.name);
    const email = text(req.body?.email).toLowerCase();
    const password = req.body?.password;
    if (!name || name.length > 100) {
      return res.status(400).json({ message: 'Enter a name of 1 to 100 characters.' });
    }
    if (!emailPattern.test(email) || email.length > 254) {
      return res.status(400).json({ message: 'Enter a valid email address.' });
    }
    if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) {
      return res.status(400).json({ message: 'Use a password of at least 8 characters and at most 72 bytes.' });
    }
    const hash = await bcrypt.hash(password, 12);
    try {
      const result = await db.query(
        'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email',
        [name, email, hash]
      );
      return startSession(res, result.rows[0], 201);
    } catch (error) {
      if (error.code === '23505' && error.constraint === 'users_email_key') {
        return res.status(409).json({ message: 'This email address is already registered.' });
      }
      throw error;
    }
  });

  router.post('/login', async (req, res) => {
    const email = text(req.body?.email).toLowerCase();
    const password = req.body?.password;
    const denied = () => res.status(401).json({ message: 'Incorrect email or password.' });
    if (!email || typeof password !== 'string' || Buffer.byteLength(password) > 72) return denied();
    const { rows: [user] } = await db.query(
      'SELECT id, name, email, password_hash FROM users WHERE lower(email) = $1', [email]
    );
    if (!user || !(await bcrypt.compare(password, user.password_hash))) return denied();
    return startSession(res, user, 200);
  });

  router.get('/me', requireUser, async (req, res) => {
    const { rows: [user] } = await db.query('SELECT id, name, email FROM users WHERE id = $1', [req.userId]);
    if (!user) return res.status(401).json({ message: 'Please log in.' });
    res.json({ user });
  });

  router.post('/logout', (_req, res) => {
    res.clearCookie(cookieName, cookie).sendStatus(204);
  });

  return { router, requireUser };
}
