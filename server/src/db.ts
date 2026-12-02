import pg from 'pg';
import { config } from './config.ts';
import { log } from './log.ts';

pg.types.setTypeParser(1082, (v) => v); // DATE → 'YYYY-MM-DD' 문자열 (타임존 변환 방지)

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: 3,
});
pool.on('error', (e) => log('error', 'db_pool_error', { message: e.message }));

export function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  values?: unknown[],
): Promise<pg.QueryResult<T>> {
  return pool.query<T>(text, values);
}

export async function withTransaction<T>(
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}
