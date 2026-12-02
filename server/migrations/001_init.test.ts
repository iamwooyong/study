import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrate } from '../scripts/migrate.ts';

const adminUrl = process.env.DATABASE_URL as string;
const dir = fileURLToPath(new URL('.', import.meta.url));
let dbName: string;
let dbUrl: string;
let firstRun: string[];
let db: pg.Client;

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

beforeAll(async () => {
  dbName = `init_${randomBytes(4).toString('hex')}`;
  await withClient(adminUrl, (c) => c.query(`CREATE DATABASE ${dbName}`));
  const u = new URL(adminUrl);
  u.pathname = `/${dbName}`;
  dbUrl = u.toString();
  firstRun = await migrate(dbUrl, dir);
  db = new pg.Client({ connectionString: dbUrl });
  await db.connect();
});

afterAll(async () => {
  await db?.end();
  await withClient(adminUrl, (c) =>
    c.query(`DROP DATABASE IF EXISTS ${dbName} WITH (FORCE)`),
  );
});

/** 트랜잭션 안에서 fn을 실행하고 항상 ROLLBACK한다. */
async function inTx<T>(fn: () => Promise<T>): Promise<T> {
  await db.query('BEGIN');
  try {
    return await fn();
  } finally {
    await db.query('ROLLBACK');
  }
}

async function insertId(text: string, params: unknown[] = []) {
  const { rows } = await db.query<{ id: string }>(
    `${text} RETURNING id`,
    params,
  );
  const id = rows[0]?.id;
  if (id === undefined) throw new Error(`no id returned: ${text}`);
  return id;
}

const insertMember = (loginId = 'learner01', nickname = '학습자') =>
  insertId(
    `INSERT INTO member (login_id, password_hash, nickname, role, status, consent_agreed_at, signed_up_at)
     VALUES ($1, 'hash', $2, 'LEARNER', 'APPROVED', now(), now())`,
    [loginId, nickname],
  );

const insertTheme = () =>
  insertId(`INSERT INTO theme (name, type) VALUES ('여행', 'PRESET')`);

const insertSession = (
  memberId: string,
  themeId: string,
  status = 'IN_PROGRESS',
  difficulty = 'ADULT_BEGINNER',
) =>
  insertId(
    `INSERT INTO learning_session (member_id, target_language, difficulty_level, theme_id, status, started_at, ended_at)
     VALUES ($1, 'EN', $2, $3, $4, now(), CASE WHEN $4 = 'COMPLETED' THEN now() END)`,
    [memberId, difficulty, themeId, status],
  );

/** fn이 pg 오류로 거부되면 그 code·constraint를 돌려준다. */
async function pgError(fn: () => Promise<unknown>) {
  const err = await fn().then(
    () => null,
    (e: unknown) => e,
  );
  if (!(err instanceof pg.DatabaseError)) {
    throw new Error(`expected pg DatabaseError, got ${String(err)}`);
  }
  return { code: err.code, constraint: err.constraint };
}

describe('001_init.sql', () => {
  it('migrate가 001을 적용한다', () => {
    expect(firstRun).toEqual(['001']);
  });

  it('DB-02 테이블 8개와 schema_migrations', async () => {
    const { rows } = await db.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
    );
    expect(rows.map((r) => r.table_name).sort()).toEqual(
      [
        'member',
        'theme',
        'learning_session',
        'utterance',
        'learning_report',
        'correction',
        'stamp',
        'auth_session',
        'schema_migrations',
      ].sort(),
    );
  });

  it('DB-02 제약 이름', async () => {
    const { rows: idx } = await db.query<{
      indexdef: string;
    }>(
      `SELECT indexdef FROM pg_indexes
       WHERE schemaname = 'public' AND indexname = 'learning_session_one_in_progress_per_member'`,
    );
    expect(idx).toHaveLength(1);
    expect(idx[0]?.indexdef).toContain('CREATE UNIQUE INDEX');
    expect(idx[0]?.indexdef).toContain("WHERE (status = 'IN_PROGRESS'::text)");

    const { rows: cons } = await db.query<{ conname: string }>(
      `SELECT conname FROM pg_constraint
       WHERE contype = 'u' AND conname = ANY($1)`,
      [
        [
          'stamp_member_study_date_key',
          'learning_report_session_id_key',
          'member_login_id_key',
        ],
      ],
    );
    expect(cons.map((r) => r.conname).sort()).toEqual([
      'learning_report_session_id_key',
      'member_login_id_key',
      'stamp_member_study_date_key',
    ]);
  });

  describe('DB-02 거부 4건', () => {
    it('같은 회원 IN_PROGRESS 2행 → 23505 (BR-14)', async () => {
      const e = await inTx(async () => {
        const m = await insertMember();
        const t = await insertTheme();
        await insertSession(m, t);
        return pgError(() => insertSession(m, t));
      });
      expect(e).toEqual({
        code: '23505',
        constraint: 'learning_session_one_in_progress_per_member',
      });
    });

    it("login_id 'AB' → CHECK 위반 (AC-01-6)", async () => {
      const e = await inTx(() => pgError(() => insertMember('AB')));
      expect(e).toEqual({
        code: '23514',
        constraint: 'member_login_id_format_check',
      });
    });

    it('닉네임 13자 → CHECK 위반 (BR-16)', async () => {
      const e = await inTx(() =>
        pgError(() => insertMember('learner01', '가'.repeat(13))),
      );
      expect(e).toEqual({ code: '23514', constraint: 'member_nickname_check' });
    });

    it("difficulty_level 'UNIVERSITY' → CHECK 위반 (BR-18)", async () => {
      const e = await inTx(async () => {
        const m = await insertMember();
        const t = await insertTheme();
        return pgError(() => insertSession(m, t, 'IN_PROGRESS', 'UNIVERSITY'));
      });
      expect(e).toEqual({
        code: '23514',
        constraint: 'learning_session_difficulty_level_check',
      });
    });
  });

  describe('추가 제약', () => {
    it('같은 회원·날짜 도장 2개 → 23505 (BR-09)', async () => {
      const e = await inTx(async () => {
        const m = await insertMember();
        const t = await insertTheme();
        const s1 = await insertSession(m, t, 'COMPLETED');
        const s2 = await insertSession(m, t, 'COMPLETED');
        const stamp = (s: string) =>
          insertId(
            `INSERT INTO stamp (member_id, study_date, session_id) VALUES ($1, '2026-12-03', $2)`,
            [m, s],
          );
        await stamp(s1);
        return pgError(() => stamp(s2));
      });
      expect(e).toEqual({
        code: '23505',
        constraint: 'stamp_member_study_date_key',
      });
    });

    it('세션당 리포트 2개 → 23505 (BR-08)', async () => {
      const e = await inTx(async () => {
        const m = await insertMember();
        const t = await insertTheme();
        const s = await insertSession(m, t, 'COMPLETED');
        const report = () =>
          insertId('INSERT INTO learning_report (session_id) VALUES ($1)', [s]);
        await report();
        return pgError(report);
      });
      expect(e).toEqual({
        code: '23505',
        constraint: 'learning_report_session_id_key',
      });
    });

    it('경계값 닉네임 12자·발화 500자는 저장된다', async () => {
      await inTx(async () => {
        const m = await insertMember('learner01', '가'.repeat(12));
        const t = await insertTheme();
        const s = await insertSession(m, t);
        await expect(
          insertId(
            `INSERT INTO utterance (session_id, speaker, text, spoken_at) VALUES ($1, 'LEARNER', $2, now())`,
            [s, 'a'.repeat(500)],
          ),
        ).resolves.toBeTypeOf('string');
      });
    });
  });

  it('같은 디렉토리로 다시 실행하면 [] (멱등)', async () => {
    expect(await migrate(dbUrl, dir)).toEqual([]);
  });
});
