import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  generateCorrections,
  generatePartnerReply,
} from '../src/claude/client.ts';
import { pool } from '../src/db.ts';
import {
  addUtterances,
  api,
  createLoggedIn,
  createMember,
  createSession,
  useTestApp,
} from './helpers.ts';

vi.mock('../src/claude/client.ts', () => ({
  generatePartnerReply: vi.fn(),
  generateCorrections: vi.fn(),
}));

useTestApp();

beforeEach(() => {
  vi.mocked(generatePartnerReply)
    .mockReset()
    .mockResolvedValue('Nice! Tell me more.');
  vi.mocked(generateCorrections).mockReset().mockResolvedValue([]);
});

const err = (code: string, message: string) => ({ error: { code, message } });
const FORBIDDEN = err('FORBIDDEN', '권한이 없어요.');
const UNAUTH = err('UNAUTHENTICATED', '로그인이 필요해요.');
const NOT_FOUND = err('NOT_FOUND', '찾을 수 없어요.');
const NOT_IN_PROGRESS = err('SESSION_NOT_IN_PROGRESS', '이미 끝난 학습이에요.');

/** SC-18 사전 조건: kid01, mj2012, ADMIN, 다른 PENDING 회원, mj2012의 COMPLETED 세션 S1과 리포트(교정 1건) */
const seed = async () => {
  const kid = await createLoggedIn({ loginId: 'kid01', nickname: '하윤' });
  const mj = await createLoggedIn({ loginId: 'mj2012', nickname: '민준' });
  const admin = await createLoggedIn({ loginId: 'admin', role: 'ADMIN' });
  const pending = await createMember({
    loginId: 'pending1',
    status: 'PENDING',
  });
  const s1 = await createSession(mj.id, { status: 'COMPLETED' });
  const [u1] = await addUtterances(s1, 5);
  const { rows } = await pool.query<{ id: string }>(
    'INSERT INTO learning_report (session_id) VALUES ($1) RETURNING id',
    [s1],
  );
  await pool.query(
    'INSERT INTO correction (report_id, utterance_id, original_text, corrected_text) VALUES ($1, $2, $3, $4)',
    [rows[0]?.id, u1, 'utterance 1', 'An utterance 1.'],
  );
  return { kid, mj, admin, pending, s1 };
};

/** 권한 거부 뒤 비교할 DB 전체 상태 (회원·세션·발화·리포트·교정·도장·테마) */
const snapshot = async () => {
  const q = async (sql: string) => (await pool.query(sql)).rows;
  return {
    members: await q(
      'SELECT id, login_id, nickname, role, status, password_hash FROM member ORDER BY id',
    ),
    sessions: await q(
      'SELECT id, member_id, status, ended_at FROM learning_session ORDER BY id',
    ),
    utterances: await q(
      'SELECT id, session_id, speaker, text FROM utterance ORDER BY id',
    ),
    reports: await q('SELECT id, session_id FROM learning_report ORDER BY id'),
    corrections: await q(
      'SELECT id, report_id, utterance_id, original_text, corrected_text FROM correction ORDER BY id',
    ),
    stamps: await q('SELECT id, member_id, study_date FROM stamp ORDER BY id'),
    themes: await q('SELECT id, name, type FROM theme ORDER BY id'),
  };
};

describe('BE-15 SC-18 권한 거부 (NFR-06)', () => {
  it('SC-18 #1 / AC-03-2 / BR-03: kid01(LEARNER)이 승인 대기 목록을 요청하면 403이고 목록이 새지 않는다', async () => {
    const { kid } = await seed();
    const before = await snapshot();
    const res = await api('GET', '/api/admin/members?status=PENDING', {
      cookie: kid.cookie,
    });
    expect(res.status).toBe(403);
    expect(res.body).toEqual(FORBIDDEN);
    expect(await snapshot()).toEqual(before);
  });

  it('SC-18 #2 / AC-04-3 / BR-03: kid01이 다른 PENDING 회원을 승인·거절하면 403이고 대상은 PENDING 그대로다', async () => {
    const { kid, pending } = await seed();
    const before = await snapshot();
    for (const action of ['approve', 'reject']) {
      const res = await api(
        'POST',
        `/api/admin/members/${pending.id}/${action}`,
        { cookie: kid.cookie },
      );
      expect(res.status).toBe(403);
      expect(res.body).toEqual(FORBIDDEN);
    }
    const { rows } = await pool.query<{ status: string }>(
      'SELECT status FROM member WHERE id = $1',
      [pending.id],
    );
    expect(rows[0]?.status).toBe('PENDING');
    expect(await snapshot()).toEqual(before);
  });

  it('SC-18 #3 / AC-05-1 / BR-04 / BR-12: kid01이 본문에 mj2012 id를 넣어 닉네임을 바꾸면 본인만 바뀌고 mj2012는 그대로다', async () => {
    const { kid, mj } = await seed();
    const before = await snapshot();
    const res = await api('PATCH', '/api/me/nickname', {
      cookie: kid.cookie,
      body: {
        nickname: '해커',
        id: mj.id,
        memberId: mj.id,
        loginId: 'mj2012',
        role: 'ADMIN',
      },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: kid.id,
      loginId: 'kid01',
      nickname: '해커',
      role: 'LEARNER',
    });
    const after = await snapshot();
    // kid01 닉네임 한 칸만 달라져야 한다
    expect(after).toEqual({
      ...before,
      members: before.members.map((m) =>
        m.id === kid.id ? { ...m, nickname: '해커' } : m,
      ),
    });
  });

  it('SC-18 #4 / AC-11-3: kid01이 mj2012의 S1 리포트를 요청하면 404이고 교정 내용이 새지 않는다', async () => {
    const { kid, s1 } = await seed();
    const before = await snapshot();
    const res = await api('GET', `/api/sessions/${s1}/report`, {
      cookie: kid.cookie,
    });
    expect(res.status).toBe(404);
    expect(res.body).toEqual(NOT_FOUND);
    expect(JSON.stringify(res.body)).not.toContain('utterance 1');
    expect(await snapshot()).toEqual(before);
  });

  it('SC-18 #5 / NFR-06 / BR-13: kid01이 타인 세션 S1에 발화하면 404이고 발화 수와 Claude 호출이 그대로다', async () => {
    const { kid, s1 } = await seed();
    const before = await snapshot();
    const res = await api('POST', `/api/sessions/${s1}/utterances`, {
      cookie: kid.cookie,
      body: { text: 'Hello' },
    });
    expect(res.status).toBe(404);
    expect(res.body).toEqual(NOT_FOUND);
    expect(generatePartnerReply).not.toHaveBeenCalled();
    expect(await snapshot()).toEqual(before);
  });

  it('SC-18 #6 / AC-09-3 / BR-13: mj2012가 본인의 COMPLETED S1에 발화하면 409이고 발화 수와 Claude 호출이 그대로다', async () => {
    const { mj, s1 } = await seed();
    const before = await snapshot();
    const res = await api('POST', `/api/sessions/${s1}/utterances`, {
      cookie: mj.cookie,
      body: { text: 'Hello again' },
    });
    expect(res.status).toBe(409);
    expect(res.body).toEqual(NOT_IN_PROGRESS);
    expect(generatePartnerReply).not.toHaveBeenCalled();
    expect(await snapshot()).toEqual(before);
  });

  it('SC-18 #7 / AC-08-2 / BR-14 / A-10: ADMIN이 학습 세션을 시작하면 403이고 세션·테마가 생기지 않는다', async () => {
    const { admin } = await seed();
    const before = await snapshot();
    const res = await api('POST', '/api/sessions', {
      cookie: admin.cookie,
      body: {
        targetLanguage: 'EN',
        difficultyLevel: 'ADULT_BEGINNER',
        customThemeName: '축구',
      },
    });
    expect(res.status).toBe(403);
    expect(res.body).toEqual(FORBIDDEN);
    const { rows } = await pool.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM learning_session WHERE member_id = $1',
      [admin.id],
    );
    expect(rows[0]?.n).toBe(0);
    expect(await snapshot()).toEqual(before);
  });

  it('SC-18 #8 / AC-14-2 / BR-01 / BR-12: 로그인하지 않고 role:"ADMIN"으로 가입해도 ADMIN이 생기지 않는다', async () => {
    await seed();
    const adminCount = async () =>
      (
        await pool.query<{ n: number }>(
          "SELECT count(*)::int AS n FROM member WHERE role = 'ADMIN'",
        )
      ).rows[0]?.n;
    expect(await adminCount()).toBe(1);
    const res = await api('POST', '/api/auth/signup', {
      body: {
        loginId: 'evil01',
        password: 'password123',
        nickname: '관리자',
        isConsentAgreed: true,
        role: 'ADMIN',
        status: 'APPROVED',
      },
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ role: 'LEARNER', status: 'PENDING' });
    expect(await adminCount()).toBe(1);
    const { rows } = await pool.query<{ role: string; status: string }>(
      "SELECT role, status FROM member WHERE login_id = 'evil01'",
    );
    expect(rows).toEqual([{ role: 'LEARNER', status: 'PENDING' }]);
  });

  it('SC-18 #9 / SA-05: 로그인하지 않고 도장 요약을 요청하면 401이고 데이터가 그대로다', async () => {
    await seed();
    const before = await snapshot();
    const res = await api('GET', '/api/me/stamps');
    expect(res.status).toBe(401);
    expect(res.body).toEqual(UNAUTH);
    expect(await snapshot()).toEqual(before);
  });
});
