import { readFile } from 'node:fs/promises';
import pg from 'pg';

if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL before migrating.');
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  // Hold a session lock across the initial schema's own transaction.
  await client.query("SELECT pg_advisory_lock(hashtext('sweety-initial-schema'))");
  const { rows: [schema] } = await client.query(
    "SELECT to_regclass('public.users') AS users, to_regclass('public.readings') AS readings"
  );
  if (!schema.users && !schema.readings) {
    await client.query(await readFile(new URL('./001_initial.sql', import.meta.url), 'utf8'));
    console.log('Created the Sweety schema.');
  } else if (!schema.users || !schema.readings) {
    throw new Error('Incomplete database schema. Check the users and readings tables.');
  } else {
    console.log('Sweety tables already exist.');
  }
  await client.query(await readFile(new URL('./002_care.sql', import.meta.url), 'utf8'));
} finally {
  await client.end();
}
