import express from 'express';
import { isCalendarDate, slots } from './reading-validation.js';
import { reportRange } from './report-range.js';

export function createReports({ db }) {
  const router = express.Router();
  router.get('/', async (req, res) => {
    const { type, date } = req.query;
    if (!['daily', 'month-to-date', 'monthly'].includes(type)) {
      return res.status(400).json({ message: 'Select a valid report type.' });
    }
    if (!isCalendarDate(date)) {
      return res.status(400).json({ message: 'Enter a valid date in YYYY-MM-DD format.' });
    }
    const range = reportRange(type, date);
    // January of year 0001 has no previous month in the supported reading calendar.
    const readings = range.start.startsWith('0000') ? [] : (await db.query(
      `SELECT id, to_char(date, 'YYYY-MM-DD') AS date, slot, value
       FROM readings WHERE user_id = $1 AND date BETWEEN $2 AND $3
       ORDER BY readings.date, array_position($4::text[], slot)`,
      [req.userId, range.start, range.end, slots]
    )).rows;

    const values = readings.map(reading => reading.value);
    const count = values.length;
    const stats = {
      count,
      highest: count ? Math.max(...values) : null,
      lowest: count ? Math.min(...values) : null,
      average: count ? (values.reduce((sum, value) => sum + value, 0) / count).toFixed(1) : null
    };
    res.json({
      type, date, range, stats, readings,
      message: count ? null : 'No readings recorded for this period yet.'
    });
  });
  return router;
}
