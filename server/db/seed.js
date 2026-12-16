import bcrypt from 'bcrypt';
import pg from 'pg';
import { slots, todayInZone } from '../src/reading-validation.js';
import { reportRange } from '../src/report-range.js';

if (!process.env.DATABASE_URL || process.env.NODE_ENV === 'production') {
  throw new Error('Set DATABASE_URL for a local development database before seeding.');
}

const email = 'demo@example.test';
const password = 'Sweety-demo-2026!';
const today = todayInZone(new Date());
const { start } = reportRange('monthly', today);
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });

await client.connect();
try {
  await client.query('BEGIN');
  const hash = await bcrypt.hash(password, 12);
  await client.query(
    "INSERT INTO users (name, email, password_hash) VALUES ('Demo', $1, $2) ON CONFLICT DO NOTHING",
    [email, hash]
  );
  const { rows: [user] } = await client.query(
    'SELECT id, password_hash FROM users WHERE lower(email) = $1 FOR UPDATE', [email]
  );
  if (!await bcrypt.compare(password, user.password_hash)) {
    throw new Error('The demo email belongs to an existing account with a different password.');
  }

  // Vary the daily count and leave dinner available for a live demonstration.
  const result = await client.query(
    `INSERT INTO readings (user_id, date, slot, value)
     SELECT $1, day, slot, 85 + ((day - DATE '2000-01-01') * 7 + position * 11) % 55
     FROM (
       SELECT $2::date + n AS day
       FROM generate_series(0, $3::date - $2::date) AS dates(n)
     ) AS calendar
     CROSS JOIN unnest($4::text[]) WITH ORDINALITY AS phases(slot, position)
     WHERE position <= CASE WHEN day = $3::date THEN 3 ELSE 1 + EXTRACT(DAY FROM day)::int % 4 END
     ON CONFLICT (user_id, date, slot) DO NOTHING`,
    [user.id, start, today, slots]
  );
  await client.query('COMMIT');
  console.log(`Added ${result.rowCount} demo readings for ${email} from ${start} through ${today}.`);
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
