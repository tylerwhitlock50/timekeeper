import pg from 'pg';

// numeric (oid 1700) comes back as a string by default; the money values here
// are small enough that float parsing is exact for display purposes. All
// billing math (totals) is done in SQL with numeric, never in JS.
pg.types.setTypeParser(1700, parseFloat);

// date (oid 1082): keep as 'YYYY-MM-DD' string instead of a local-midnight
// Date object, which shifts a day when serialized to JSON in UTC.
pg.types.setTypeParser(1082, (v) => v);

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

export async function withTransaction<T>(
  fn: (client: pg.PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
