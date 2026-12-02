import pg from 'pg';
const { Pool } = pg;

// In production DATABASE_URL points at Neon (use its pooled connection string);
// locally it falls back to the Postgres running on this machine.
const pool = process.env.DATABASE_URL
  ? new Pool({ connectionString: process.env.DATABASE_URL, max: 5 })
  : new Pool({
      user: 'javierq',
      host: 'localhost',
      database: 'postgres',
      port: 5432,
    });

// Return DATE columns as 'YYYY-MM-DD' strings instead of local-midnight Date objects
pg.types.setTypeParser(1082, (val) => val);

pg.types.setTypeParser(1700, function (val) {
  return parseFloat(val);
});
export default pool;
