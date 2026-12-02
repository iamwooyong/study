import { describe, expect, it } from 'vitest';
import { pool } from '../src/db.ts';
import type { ThemeType } from '../src/domain/enums.ts';
import { api, createLoggedIn, useTestApp } from './helpers.ts';

useTestApp();

const insertTheme = async (name: string, type: ThemeType) =>
  (
    await pool.query<{ id: string }>(
      'INSERT INTO theme (name, type) VALUES ($1, $2) RETURNING id',
      [name, type],
    )
  ).rows[0]?.id;

describe('BE-06 GET /api/themes (FR-07)', () => {
  it('DA-11 / G-08 / AC-07-1: CUSTOM 테마가 있어도 PRESET만 id 순으로 준다', async () => {
    const { cookie } = await createLoggedIn();
    const travel = await insertTheme('여행', 'PRESET');
    await insertTheme('우리집 강아지', 'CUSTOM');
    const soccer = await insertTheme('축구', 'PRESET');
    await insertTheme('비밀 이야기', 'CUSTOM');

    const res = await api('GET', '/api/themes', { cookie });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      themes: [
        { id: travel, name: '여행', type: 'PRESET' },
        { id: soccer, name: '축구', type: 'PRESET' },
      ],
    });
  });

  it('DA-11: CUSTOM만 있으면 빈 배열', async () => {
    const { cookie } = await createLoggedIn();
    await insertTheme('우리집 강아지', 'CUSTOM');
    const res = await api('GET', '/api/themes', { cookie });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ themes: [] });
  });

  it('로그인하지 않으면 401', async () => {
    await insertTheme('여행', 'PRESET');
    const res = await api('GET', '/api/themes');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      error: { code: 'UNAUTHENTICATED', message: '로그인이 필요해요.' },
    });
  });
});
