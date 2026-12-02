import { randomBytes } from 'node:crypto';
import pg from 'pg';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { pool, query, withTransaction } from './db.ts';

const table = `db_test_${randomBytes(4).toString('hex')}`;

beforeAll(async () => {
  await query(`CREATE TABLE ${table} (id int, d date)`);
});

afterAll(async () => {
  await query(`DROP TABLE IF EXISTS ${table}`);
  await pool.end();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('query', () => {
  it('파라미터 쿼리', async () => {
    const r = await query<{ n: number }>('SELECT $1::int AS n', [1]);
    expect(r.rows[0]?.n).toBe(1);
  });

  it("DB-01 date가 'YYYY-MM-DD' 문자열", async () => {
    await query(`INSERT INTO ${table}(id, d) VALUES ($1, $2)`, [
      100,
      '2026-12-03',
    ]);
    const r = await query<{ d: unknown }>(
      `SELECT d FROM ${table} WHERE id = 100`,
    );
    expect(r.rows[0]?.d).toBe('2026-12-03');
    expect(typeof r.rows[0]?.d).toBe('string');

    const r2 = await query<{ d: unknown }>(`SELECT '2026-01-01'::date AS d`);
    expect(r2.rows[0]?.d).toBe('2026-01-01');
    expect(typeof r2.rows[0]?.d).toBe('string');
  });
});

describe('withTransaction', () => {
  it('커밋: 반환값 전달, 다른 연결에서 행이 보인다', async () => {
    const result = await withTransaction(async (c) => {
      await c.query(`INSERT INTO ${table}(id) VALUES (1)`);
      return 'ok';
    });
    expect(result).toBe('ok');

    const other = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await other.connect();
    try {
      const r = await other.query(
        `SELECT count(*)::int AS n FROM ${table} WHERE id = 1`,
      );
      expect(r.rows[0]?.n).toBe(1);
    } finally {
      await other.end();
    }
  });

  it('롤백: 콜백 오류를 그대로 reject하고 행을 남기지 않는다', async () => {
    const boom = new Error('boom');
    await expect(
      withTransaction(async (c) => {
        await c.query(`INSERT INTO ${table}(id) VALUES (2)`);
        throw boom;
      }),
    ).rejects.toBe(boom);
    const r = await query<{ n: number }>(
      `SELECT count(*)::int AS n FROM ${table} WHERE id = 2`,
    );
    expect(r.rows[0]?.n).toBe(0);
  });

  it('실패한 트랜잭션 5회 후에도 클라이언트가 반환되어 query 성공', async () => {
    for (let i = 0; i < 5; i++) {
      await expect(
        withTransaction(async () => {
          throw new Error(`fail ${i}`);
        }),
      ).rejects.toThrow(`fail ${i}`);
    }
    const r = await query<{ n: number }>('SELECT 1 AS n');
    expect(r.rows[0]?.n).toBe(1);
    expect(pool.totalCount).toBe(pool.idleCount);
  });
});

describe('pool', () => {
  it('max 3', () => {
    expect(pool.options.max).toBe(3);
  });

  it('pool error를 db_pool_error로 로그한다', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    pool.emit('error', new Error('x'));
    expect(spy).toHaveBeenCalledTimes(1);
    const obj = JSON.parse(spy.mock.calls[0]?.[0] as string) as Record<
      string,
      unknown
    >;
    expect(obj).toMatchObject({
      level: 'error',
      event: 'db_pool_error',
      message: 'x',
    });
  });
});
