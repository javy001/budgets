// Applies server/migrations/*.sql in order, once each, recording what ran in
// budget.schema_migrations. Uses DATABASE_URL (Neon) if set, else the local Postgres.
//   npm run migrate --prefix server
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pool from '../db.js';

const dir = fileURLToPath(new URL('../migrations/', import.meta.url));

const client = await pool.connect();
try {
  await client.query('CREATE SCHEMA IF NOT EXISTS budget');
  await client.query(
    `CREATE TABLE IF NOT EXISTS budget.schema_migrations (
       name text PRIMARY KEY,
       applied_at timestamptz NOT NULL DEFAULT now()
     )`,
  );
  const { rows } = await client.query('SELECT name FROM budget.schema_migrations');
  const applied = new Set(rows.map((r) => r.name));
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = await readFile(dir + file, 'utf8');
    await client.query('BEGIN');
    try {
      await client.query(sql);
      await client.query('INSERT INTO budget.schema_migrations (name) VALUES ($1)', [file]);
      await client.query('COMMIT');
      console.log(`applied ${file}`);
    } catch (err) {
      await client.query('ROLLBACK');
      throw new Error(`${file} failed: ${err.message}`);
    }
  }
  console.log('migrations up to date');
} finally {
  client.release();
  await pool.end();
}
