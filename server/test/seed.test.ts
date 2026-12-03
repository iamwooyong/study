import { describe, expect, it } from 'vitest';
import { PRESET_THEMES, seed } from '../scripts/seed.ts';
import { pool } from '../src/db.ts';
import { api, useTestApp } from './helpers.ts';

useTestApp();

const ENV = { ADMIN_LOGIN_ID: 'admin01', ADMIN_PASSWORD: 'adminpass123' };

async function counts(): Promise<{ member: number; theme: number }> {
  const { rows } = await pool.query<{ member: number; theme: number }>(
    'SELECT (SELECT count(*)::int FROM member) AS member, (SELECT count(*)::int FROM theme) AS theme',
  );
  return rows[0] as { member: number; theme: number };
}

describe('DB-03 시드', () => {
  it('PA-07 / FR-14: 두 번 실행해도 관리자 1명, PRESET 이름별 1개 (멱등)', async () => {
    const first = await seed(ENV);
    expect(first).toEqual({
      adminCreated: true,
      themesCreated: [...PRESET_THEMES],
    });
    const second = await seed(ENV);
    expect(second).toEqual({ adminCreated: false, themesCreated: [] });

    const admins = await pool.query(
      "SELECT login_id, role, status, nickname FROM member WHERE role = 'ADMIN'",
    );
    expect(admins.rows).toEqual([
      {
        login_id: 'admin01',
        role: 'ADMIN',
        status: 'APPROVED',
        nickname: '관리자',
      },
    ]);
    const themes = await pool.query(
      "SELECT name, count(*)::int AS n FROM theme WHERE type = 'PRESET' GROUP BY name ORDER BY name",
    );
    expect(themes.rows).toEqual(
      [...PRESET_THEMES].sort().map((name) => ({ name, n: 1 })),
    );
  });

  it('같은 이름의 CUSTOM 테마가 있어도 PRESET은 넣는다', async () => {
    await pool.query(
      "INSERT INTO theme (name, type) VALUES ('여행', 'CUSTOM')",
    );
    const r = await seed(ENV);
    expect(r.themesCreated).toEqual([...PRESET_THEMES]);
  });

  it('AC-14-1 / SC-02: 시드 관리자로 POST /api/auth/login 이 성공한다', async () => {
    await seed(ENV);
    const res = await api('POST', '/api/auth/login', {
      body: { loginId: ENV.ADMIN_LOGIN_ID, password: ENV.ADMIN_PASSWORD },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toMatch(/^sid=/);
  });

  it.each([
    ['ADMIN_LOGIN_ID 누락', { ADMIN_PASSWORD: ENV.ADMIN_PASSWORD }],
    ['ADMIN_PASSWORD 누락', { ADMIN_LOGIN_ID: ENV.ADMIN_LOGIN_ID }],
    ['빈 문자열', { ADMIN_LOGIN_ID: '', ADMIN_PASSWORD: '' }],
    ['아이디 형식 위반', { ...ENV, ADMIN_LOGIN_ID: 'Admin!' }],
    ['비밀번호 길이 위반', { ...ENV, ADMIN_PASSWORD: 'short' }],
  ] as [string, Record<string, string>][])(
    '%s면 실패하고 아무것도 만들지 않는다',
    async (_, env) => {
      const err = await seed(env).catch((e: Error) => e);
      expect(err).toBeInstanceOf(Error);
      if (env.ADMIN_PASSWORD) {
        expect((err as Error).message).not.toContain(env.ADMIN_PASSWORD);
      }
      expect(await counts()).toEqual({ member: 0, theme: 0 });
    },
  );
});
