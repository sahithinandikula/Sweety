import express from 'express';
import { ReadingError, todayInZone } from './reading-validation.js';

const nutrients = ['water', 'protein', 'vitaminC', 'vitaminD', 'vitaminB12'];
const types = ['Pills', 'Water', 'Balanced meal'];
const validNumber = n => Number.isFinite(n) && n >= 0 && n <= 100000 && +n.toFixed(2) === n;

function validAmounts(values, goals) {
  return values && typeof values === 'object' && !Array.isArray(values) &&
    Object.entries(values).every(([key, n]) => {
      if (goals && ['fasting', 'afterMeal'].includes(key)) {
        return Number.isInteger(n) && n >= 70 && n < 250;
      }
      return nutrients.includes(key) && validNumber(n) && (!goals || n > 0);
    });
}

function validSchedule(reminders, completed) {
  if (!Array.isArray(reminders) || reminders.length > 32 || !Array.isArray(completed)) return false;
  const ids = new Set();
  for (const item of reminders) {
    if (!item || !types.includes(item.type) || typeof item.time !== 'string' ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(item.time) || Object.keys(item).length !== 2) return false;
    ids.add(item.type + '@' + item.time);
  }
  return ids.size === reminders.length && new Set(completed).size === completed.length &&
    completed.every(id => ids.has(id));
}

export function createCare({ db, now = () => new Date() }) {
  const router = express.Router();
  router.use((req, res, next) => {
    // A sign-in in another tab can change the shared session cookie.
    if (req.query.account !== undefined && req.query.account !== String(req.userId)) {
      return res.status(401).json({ message: 'Your account changed. Please sign in again.' });
    }
    try { req.day = todayInZone(now(), req.get('X-Timezone')); }
    catch (error) {
      if (error instanceof ReadingError) return res.status(400).json({ message: error.message });
      throw error;
    }
    next();
  });

  router.get('/', async (req, res) => {
    const { rows } = await db.query(
      `SELECT revision, goals, reminders, intake, completed FROM care_plans
       LEFT JOIN care_days ON care_days.user_id = care_plans.user_id AND date = $2
       WHERE care_plans.user_id = $1`,
      [req.userId, req.day]);
    res.json({ date: req.day, revision: 0, goals: {}, reminders: [], ...rows[0],
      intake: rows[0]?.intake ?? {}, completed: rows[0]?.completed ?? [] });
  });

  router.put('/', async (req, res) => {
    const { date, revision, goals, reminders, intake, completed } = req.body ?? {};
    if (date !== req.day || !Number.isInteger(revision) || revision < 0 || revision >= 2147483647 ||
        !validAmounts(goals, true) || !validAmounts(intake, false) || !validSchedule(reminders, completed)) {
      return res.status(400).json({ message: 'Check today’s date, amounts and reminder times.' });
    }
    // Update the schedule and today’s log atomically. A stale tab must never undo a pill check-off.
    const { rows } = await db.query(
      `WITH saved AS (
         INSERT INTO care_plans (user_id, revision, goals, reminders)
         SELECT $1::integer, 1, $2::jsonb, $3::jsonb
         WHERE $4::integer = 0 OR EXISTS (SELECT 1 FROM care_plans WHERE user_id = $1)
         ON CONFLICT (user_id) DO UPDATE SET revision = care_plans.revision + 1,
           goals = excluded.goals, reminders = excluded.reminders
         WHERE care_plans.revision = $4
         RETURNING user_id, revision
       ), logged AS (
         INSERT INTO care_days (user_id, date, intake, completed)
         SELECT user_id, $5::date, $6::jsonb, $7::jsonb FROM saved
         ON CONFLICT (user_id, date) DO UPDATE SET intake = excluded.intake, completed = excluded.completed
       ) SELECT revision FROM saved`,
      [req.userId, goals, JSON.stringify(reminders), revision, date, intake, JSON.stringify(completed)]);
    if (!rows.length) return res.status(409).json({ message: 'Your plan changed elsewhere. Reload before editing.' });
    res.json({ date, revision: rows[0].revision, goals, reminders, intake, completed });
  });
  return router;
}
