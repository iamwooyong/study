import { describe, expect, it } from 'vitest';
import { pool } from '../src/db.ts';
import type { MemberStatus } from '../src/domain/enums.ts';
import {
  api,
  createLoggedIn,
  createMember,
  ORIGIN,
  useTestApp,
} from './helpers.ts';

useTestApp();

const err = (code: string, message: string) => ({ error: { code, message } });
const FORBIDDEN = err('FORBIDDEN', '권한이 없어요.');
const UNAUTH = err('UNAUTHENTICATED', '로그인이 필요해요.');
const NOT_PENDING = err(
  'MEMBER_NOT_PENDING',
  '승인 대기 중인 회원이 아니에요.',
);
const NOT_FOUND = err('NOT_FOUND', '찾을 수 없어요.');

const statusOf = async (id: string) =>
  (
    await pool.query<{ status: MemberStatus }>(
      'SELECT status FROM member WHERE id = $1',
      [id],
    )
  ).rows[0]?.status;
const admin = () => createLoggedIn({ loginId: 'admin', role: 'ADMIN' });
const list = (cookie?: string, query = '?status=PENDING') =>
  api('GET', `/api/admin/members${query}`, { cookie });
const act = (action: 'approve' | 'reject', id: string, cookie?: string) =>
  api('POST', `/api/admin/members/${id}/${action}`, { cookie });

describe('BE-05 GET /api/admin/members (FR-03)', () => {
  it('AC-03-1 / SC-02: PENDING 회원만 신청일 순(kid01 → mj2012)으로 AdminMember 형태로 준다', async () => {
    const { cookie } = await admin();
    // 일부러 늦게 신청한 회원을 먼저 넣어 id 순이 아니라 신청일 순인지 본다
    const mj = await createMember({
      loginId: 'mj2012',
      nickname: '민준',
      status: 'PENDING',
      signedUpAt: new Date('2026-12-02T11:30:00.000Z'),
    });
    const kid = await createMember({
      loginId: 'kid01',
      nickname: '하윤',
      status: 'PENDING',
      signedUpAt: new Date('2026-12-02T10:00:00.000Z'),
    });
    await createMember({ loginId: 'approved1', status: 'APPROVED' });
    await createMember({ loginId: 'rejected1', status: 'REJECTED' });

    const res = await list(cookie);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      members: [
        {
          id: kid.id,
          loginId: 'kid01',
          nickname: '하윤',
          status: 'PENDING',
          signedUpAt: '2026-12-02T10:00:00.000Z',
        },
        {
          id: mj.id,
          loginId: 'mj2012',
          nickname: '민준',
          status: 'PENDING',
          signedUpAt: '2026-12-02T11:30:00.000Z',
        },
      ],
    });
  });

  it('AC-03-1 / SA-07: 승인·거절한 회원은 목록에서 빠진다', async () => {
    const { cookie } = await admin();
    const kid = await createMember({ loginId: 'kid01', status: 'PENDING' });
    const spam = await createMember({ loginId: 'spam99', status: 'PENDING' });
    const mj = await createMember({ loginId: 'mj2012', status: 'PENDING' });
    expect((await act('approve', kid.id, cookie)).status).toBe(200);
    expect((await act('reject', spam.id, cookie)).status).toBe(200);

    const res = await list(cookie);
    expect(res.status).toBe(200);
    expect(res.body.members.map((m: { id: string }) => m.id)).toEqual([mj.id]);
  });

  it('승인 대기 회원이 없으면 빈 배열', async () => {
    const { cookie } = await admin();
    const res = await list(cookie);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ members: [] });
  });

  it('AC-03-2 / BR-03: LEARNER가 목록을 요청하면 403 FORBIDDEN', async () => {
    const { cookie } = await createLoggedIn();
    await createMember({ status: 'PENDING' });
    const res = await list(cookie);
    expect(res.status).toBe(403);
    expect(res.body).toEqual(FORBIDDEN);
  });

  it('AC-03-2: 로그인하지 않으면 401', async () => {
    const res = await list();
    expect(res.status).toBe(401);
    expect(res.body).toEqual(UNAUTH);
  });

  it.each([
    ['status=APPROVED', '?status=APPROVED'],
    ['status 없음', ''],
    ['status=pending (소문자)', '?status=pending'],
  ])('ADMIN이어도 %s → 400 VALIDATION_ERROR', async (_label, query) => {
    const { cookie } = await admin();
    const res = await list(cookie, query);
    expect(res.status).toBe(400);
    expect(res.body).toEqual(
      err('VALIDATION_ERROR', '입력값을 확인해 주세요.'),
    );
  });
});

describe('BE-05 POST /api/admin/members/:id/approve|reject (FR-04)', () => {
  it.each([
    ['approve', 'APPROVED'],
    ['reject', 'REJECTED'],
  ] as const)(
    'AC-04-1 / SC-02·SC-03: %s → %s, 응답은 AdminMember',
    async (action, expected) => {
      const { cookie } = await admin();
      const target = await createMember({
        loginId: 'kid01',
        nickname: '하윤',
        status: 'PENDING',
        signedUpAt: new Date('2026-12-02T10:00:00.000Z'),
      });
      const res = await act(action, target.id, cookie);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        id: target.id,
        loginId: 'kid01',
        nickname: '하윤',
        status: expected,
        signedUpAt: '2026-12-02T10:00:00.000Z',
      });
      expect(await statusOf(target.id)).toBe(expected);
    },
  );

  it('AC-04-1 / SC-02: 승인된 회원은 로그인할 수 있다', async () => {
    const { cookie } = await admin();
    const target = await createMember({ loginId: 'kid01', status: 'PENDING' });
    await act('approve', target.id, cookie);
    const res = await api('POST', '/api/auth/login', {
      body: { loginId: 'kid01', password: target.password },
    });
    expect(res.status).toBe(200);
  });

  it.each([
    ['approve', 'APPROVED'],
    ['reject', 'APPROVED'],
    ['approve', 'REJECTED'],
    ['reject', 'REJECTED'],
  ] as const)(
    'AC-04-2 / BR-03: %s를 %s 회원에게 → 409 MEMBER_NOT_PENDING, 상태 그대로',
    async (action, current) => {
      const { cookie } = await admin();
      const target = await createMember({ status: current });
      const res = await act(action, target.id, cookie);
      expect(res.status).toBe(409);
      expect(res.body).toEqual(NOT_PENDING);
      expect(await statusOf(target.id)).toBe(current);
    },
  );

  it('AC-04-2: ADMIN 자신을 거절해도 409, ADMIN/APPROVED 그대로', async () => {
    const { id, cookie } = await admin();
    const res = await act('reject', id, cookie);
    expect(res.status).toBe(409);
    expect(await statusOf(id)).toBe('APPROVED');
  });

  it.each([
    ['없는 id', '999999'],
    ['숫자가 아닌 id', 'abc'],
    ['19자리 id', '1'.repeat(19)],
  ])('%s → 404 NOT_FOUND, 다른 회원 상태 그대로', async (_label, id) => {
    const { cookie } = await admin();
    const other = await createMember({ status: 'PENDING' });
    for (const action of ['approve', 'reject'] as const) {
      const res = await act(action, id, cookie);
      expect(res.status).toBe(404);
      expect(res.body).toEqual(NOT_FOUND);
    }
    expect(await statusOf(other.id)).toBe('PENDING');
  });

  it.each(['approve', 'reject'] as const)(
    'AC-04-3 / BR-03: LEARNER의 %s → 403, 대상은 PENDING 그대로',
    async (action) => {
      const { cookie } = await createLoggedIn();
      const target = await createMember({ status: 'PENDING' });
      const res = await act(action, target.id, cookie);
      expect(res.status).toBe(403);
      expect(res.body).toEqual(FORBIDDEN);
      expect(await statusOf(target.id)).toBe('PENDING');
    },
  );

  it('로그인하지 않으면 401, 대상은 PENDING 그대로', async () => {
    const target = await createMember({ status: 'PENDING' });
    const res = await act('approve', target.id);
    expect(res.status).toBe(401);
    expect(res.body).toEqual(UNAUTH);
    expect(await statusOf(target.id)).toBe('PENDING');
  });

  it('CSRF: 허용되지 않은 Origin이면 ADMIN이어도 403, 대상은 PENDING 그대로', async () => {
    const { cookie } = await admin();
    const target = await createMember({ status: 'PENDING' });
    const res = await api('POST', `/api/admin/members/${target.id}/approve`, {
      cookie,
      origin: 'https://evil.example',
    });
    expect(res.status).toBe(403);
    expect(res.body).toEqual(
      err('ORIGIN_NOT_ALLOWED', '허용되지 않은 출처예요.'),
    );
    expect(await statusOf(target.id)).toBe('PENDING');
    // 같은 요청을 허용 출처로 보내면 통과한다 (대조군)
    const ok = await api('POST', `/api/admin/members/${target.id}/approve`, {
      cookie,
      origin: ORIGIN,
    });
    expect(ok.status).toBe(200);
  });
});
