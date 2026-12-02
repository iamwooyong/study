import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const FILE_PATTERN = /^(\d{3})_.+\.sql$/;

/** 미적용 마이그레이션을 파일 단위 트랜잭션으로 적용하고, 이번에 적용한 version 목록을 반환한다. */
export async function migrate(
  connectionString: string,
  dir: string,
): Promise<string[]> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
    );
    const files = (await readdir(dir))
      .filter((f) => FILE_PATTERN.test(f))
      .sort();
    const seen = new Set<string>();
    for (const f of files) {
      const version = f.slice(0, 3);
      if (seen.has(version)) {
        throw new Error(`duplicate migration version ${version}: ${f}`);
      }
      seen.add(version);
    }
    const { rows } = await client.query<{ version: string }>(
      'SELECT version FROM schema_migrations',
    );
    const done = new Set(rows.map((r) => r.version));
    const applied: string[] = [];
    for (const file of files) {
      const version = file.slice(0, 3);
      if (done.has(version)) continue;
      const sql = await readFile(join(dir, file), 'utf8');
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query(
          'INSERT INTO schema_migrations(version) VALUES ($1)',
          [version],
        );
        await client.query('COMMIT');
      } catch (e) {
        await client.query('ROLLBACK');
        throw new Error(`migration ${file} failed: ${(e as Error).message}`, {
          cause: e,
        });
      }
      applied.push(version);
    }
    return applied;
  } finally {
    await client.end();
  }
}

/* v8 ignore start */
if (import.meta.main) {
  const url = process.env.DATABASE_URL_UNPOOLED;
  if (!url) {
    console.error('DATABASE_URL_UNPOOLED is required');
    process.exit(1);
  }
  const applied = await migrate(
    url,
    fileURLToPath(new URL('../migrations', import.meta.url)),
  );
  console.log(
    applied.length > 0
      ? `applied: ${applied.join(', ')}`
      : 'no pending migrations',
  );
}
/* v8 ignore stop */
