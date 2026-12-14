import express from 'express';
import { duplicateSlot, ReadingError, todayInZone, validateReading } from './reading-validation.js';

const fields = "id, to_char(date, 'YYYY-MM-DD') AS date, slot, value";
const notFound = () => new ReadingError(404, 'Reading not found.');

function pageNumber(raw, fallback, max) {
  if (raw === undefined) return fallback;
  if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw) || Number(raw) > max) {
    throw new ReadingError(400, 'Enter a valid page and a limit between 1 and 100.');
  }
  return Number(raw);
}

export function createReadings({ db, now = () => new Date() }) {
  const router = express.Router();

  router.param('id', (_req, _res, next, id) => {
    if (!/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) return next(notFound());
    next();
  });

  router.get('/', async (req, res) => {
    const page = pageNumber(req.query.page, 1, 2147483647);
    const limit = pageNumber(req.query.limit, 20, 100);
    const { rows } = await db.query(
      `SELECT ${fields} FROM readings WHERE user_id = $1
       ORDER BY readings.date DESC, id DESC LIMIT $2 OFFSET $3`,
      [req.userId, limit + 1, (page - 1) * limit]
    );
    res.json({ readings: rows.slice(0, limit), page, limit, hasMore: rows.length > limit });
  });

  router.get('/:id', async (req, res) => {
    const { rows } = await db.query(
      `SELECT ${fields} FROM readings WHERE user_id = $1 AND id = $2`, [req.userId, req.params.id]
    );
    if (!rows.length) throw notFound();
    res.json({ reading: rows[0] });
  });

  async function save(req, res) {
    const userId = req.userId;
    const id = req.params.id ?? null;
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      // Serialize saves for one patient so concurrent submissions see the latest daily count.
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
      if (id !== null) {
        const current = await client.query(
          'SELECT id FROM readings WHERE user_id = $1 AND id = $2 FOR UPDATE', [userId, id]
        );
        if (!current.rowCount) throw notFound();
      }
      const today = todayInZone(now(), req.get('X-Timezone'));
      const { date, slot, value } = validateReading(req.body, today);
      const others = await client.query(
        'SELECT slot FROM readings WHERE user_id = $1 AND date = $2 AND id IS DISTINCT FROM $3::integer',
        [userId, date, id]
      );
      if (others.rowCount >= 4) throw new ReadingError(409, 'You can add only 4 readings per day.');
      if (others.rows.some(row => row.slot === slot)) throw duplicateSlot(slot);

      const args = [userId, date, slot, value];
      const result = id === null
        ? await client.query(
          `INSERT INTO readings (user_id, date, slot, value) VALUES ($1, $2, $3, $4) RETURNING ${fields}`, args)
        : await client.query(
          `UPDATE readings SET date = $2, slot = $3, value = $4 WHERE user_id = $1 AND id = $5 RETURNING ${fields}`,
          [...args, id]);
      await client.query('COMMIT');
      res.status(id === null ? 201 : 200).json({ reading: result.rows[0] });
    } catch (error) {
      await client.query('ROLLBACK');
      if (error.code === '23505' && error.constraint === 'readings_user_date_slot_key') {
        throw duplicateSlot(req.body.slot);
      }
      throw error;
    } finally {
      client.release();
    }
  }

  router.post('/', save);
  router.put('/:id', save);
  router.delete('/:id', async (req, res) => {
    const result = await db.query('DELETE FROM readings WHERE user_id = $1 AND id = $2', [req.userId, req.params.id]);
    if (!result.rowCount) throw notFound();
    res.sendStatus(204);
  });

  router.use((error, _req, res, next) => {
    if (error instanceof ReadingError) return res.status(error.status).json({ message: error.message });
    next(error);
  });
  return router;
}
