import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import pg from 'pg';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrate } from './migrate.ts';

const adminUrl = process.env.DATABASE_URL as string;
let dbName: string;
let dbUrl: string;
let dir: string;

async function withClient<T>(
  url: string,
  fn: (c: pg.Client) => Promise<T>,
): Promise<T> {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

const sql = <T extends pg.QueryResultRow>(text: string) =>
  withClient(dbUrl, async (c) => (await c.query<T>(text)).rows);

async function versions(): Promise<string[]> {
  const [reg] = await sql<{ t: string | null }>(
    `SELECT to_regclass('schema_migrations')::text AS t`,
  );
  if (reg?.t == null) return [];
  return (
    await sql<{ version: string }>(
      'SELECT version FROM schema_migrations ORDER BY version',
    )
  ).map((r) => r.version);
}

const tableExists = async (name: string) =>
  (
    await sql<{ t: string | null }>(`SELECT to_regclass('${name}')::text AS t`)
  )[0]?.t != null;

const write = (file: string, body: string) =>
  fs.writeFile(path.join(dir, file), body);

beforeEach(async () => {
  dbName = `mig_${randomBytes(4).toString('hex')}`;
  await withClient(adminUrl, (c) => c.query(`CREATE DATABASE ${dbName}`));
  const u = new URL(adminUrl);
  u.pathname = `/${dbName}`;
  dbUrl = u.toString();
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'mig-'));
});

afterEach(async () => {
  await withClient(adminUrl, (c) =>
    c.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`),
  );
  await fs.rm(dir, { recursive: true, force: true });
});

describe('migrate', () => {
  it('번호 순으로 적용하고 이력을 남긴다', async () => {
    await write('002_b.sql', 'INSERT INTO a(id) VALUES (1);');
    await write('001_a.sql', 'CREATE TABLE a(id int);');
    expect(await migrate(dbUrl, dir)).toEqual(['001', '002']);
    const rows = await sql<{ version: string; applied_at: Date | null }>(
      'SELECT version, applied_at FROM schema_migrations ORDER BY version',
    );
    expect(rows.map((r) => r.version)).toEqual(['001', '002']);
    expect(rows.every((r) => r.applied_at instanceof Date)).toBe(true);
    expect(
      (await sql<{ n: number }>('SELECT count(*)::int AS n FROM a'))[0]?.n,
    ).toBe(1);
  });

  it('DB-01 두 번째 실행 시 아무것도 적용 안 함', async () => {
    await write('001_a.sql', 'CREATE TABLE a(id int);');
    await write('002_b.sql', 'INSERT INTO a(id) VALUES (1);');
    await migrate(dbUrl, dir);
    expect(await migrate(dbUrl, dir)).toEqual([]);
    expect(await versions()).toEqual(['001', '002']);
    expect(
      (await sql<{ n: number }>('SELECT count(*)::int AS n FROM a'))[0]?.n,
    ).toBe(1);
  });

  it('DB-01 문법 오류 마이그레이션 롤백·미기록', async () => {
    await write('001_a.sql', 'CREATE TABLE a(id int);');
    await write('002_b.sql', 'CREATE TABLE y(id int); CREATE TABLE broken (');
    const err = await migrate(dbUrl, dir).then(
      () => null,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toMatch(/002/);
    expect((err as Error).cause).toBeInstanceOf(Error);
    expect(await tableExists('y')).toBe(false);
    expect(await versions()).toEqual(['001']);

    await write('002_b.sql', 'CREATE TABLE y(id int);');
    expect(await migrate(dbUrl, dir)).toEqual(['002']);
    expect(await tableExists('y')).toBe(true);
    expect(await versions()).toEqual(['001', '002']);
  });

  it('빈 폴더 → [] 이고 schema_migrations 테이블을 만든다', async () => {
    expect(await migrate(dbUrl, dir)).toEqual([]);
    expect(await tableExists('schema_migrations')).toBe(true);
  });

  it('NNN_*.sql이 아닌 파일은 무시한다', async () => {
    await write('README.md', 'not sql');
    await write('.gitkeep', '');
    await write('01_x.sql', 'SELECT broken syntax (');
    await write('001_a.sql', 'CREATE TABLE a(id int);');
    expect(await migrate(dbUrl, dir)).toEqual(['001']);
  });

  it('접두 번호가 중복되면 아무것도 적용하지 않고 duplicate 오류', async () => {
    await write('001_a.sql', 'CREATE TABLE a(id int);');
    await write('001_b.sql', 'CREATE TABLE b(id int);');
    await expect(migrate(dbUrl, dir)).rejects.toThrow(/duplicate/);
    expect(await tableExists('a')).toBe(false);
    expect(await tableExists('b')).toBe(false);
    expect(await versions()).toEqual([]);
  });
});
