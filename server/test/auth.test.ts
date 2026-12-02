import { createHash } from 'node:crypto';
import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express, { type Request, type Response } from 'express';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { pool } from '../src/db.ts';
import {
  hashPassword,
  hashToken,
  verifyPassword,
} from '../src/features/auth/service.ts';
import { currentMember, requireRole } from '../src/http/auth.ts';
import { AppError, errorHandler } from '../src/http/errors.ts';
import {
  api,
  captureLogs,
  createLoggedIn,
  createMember,
  DEFAULT_PASSWORD,
  login,
  ORIGIN,
  useTestApp,
} from './helpers.ts';

useTestApp();

const T = '2026-12-02T14:50:00.000Z';
const DAY_MS = 24 * 3600 * 1000;

const signup = (body: unknown) => api('POST', '/api/auth/signup', { body });
const validSignup = (over: Record<string, unknown> = {}) => ({
  loginId: 'hayun01',
  password: DEFAULT_PASSWORD,
  nickname: '하윤',
  isConsentAgreed: true,
  ...over,
});
const memberCount = async () =>
  (await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM member'))
    .rows[0]?.n;
const authSessionCount = async () =>
  (
    await pool.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM auth_session',
    )
  ).rows[0]?.n;
const fixTime = (iso: string) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(iso);
};
const err = (code: string, message: string) => ({ error: { code, message } });
const VALIDATION = err('VALIDATION_ERROR', '입력값을 확인해 주세요.');
const UNAUTH = err('UNAUTHENTICATED', '로그인이 필요해요.');

describe('BE-04 POST /api/auth/signup (FR-01)', () => {
  it('AC-01-1 / BR-01: 가입하면 LEARNER/PENDING 회원이 생기고 password_hash는 평문과 다른 scrypt 해시다', async () => {
    fixTime(T);
    const res = await signup(validSignup());
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      loginId: 'hayun01',
      nickname: '하윤',
      role: 'LEARNER',
      status: 'PENDING',
    });
    const { rows } = await pool.query(
      'SELECT id::text, role, status, password_hash, consent_agreed_at, signed_up_at FROM member',
    );
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row.id).toBe(res.body.id);
    expect(row.role).toBe('LEARNER');
    expect(row.status).toBe('PENDING');
    expect(row.password_hash).not.toBe(DEFAULT_PASSWORD);
    expect(row.password_hash).not.toContain(DEFAULT_PASSWORD);
    expect(row.password_hash).toMatch(/^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$/);
    // NF-01: 동의 시각과 가입 시각은 라우트의 now (원칙 4.6)
    expect(row.consent_agreed_at.toISOString()).toBe(T);
    expect(row.signed_up_at.toISOString()).toBe(T);
  });

  it('BR-16: 닉네임 앞뒤 공백은 제거해 저장한다', async () => {
    const res = await signup(validSignup({ nickname: ' 하윤 ' }));
    expect(res.status).toBe(201);
    expect(res.body.nickname).toBe('하윤');
  });

  it.each([
    ['동의 필드 없음 (AC-01-3)', { isConsentAgreed: undefined }],
    ['동의 false (AC-01-3)', { isConsentAgreed: false }],
    ['동의가 문자열 "true"', { isConsentAgreed: 'true' }],
    ['닉네임 "  " (AC-01-2, BR-16)', { nickname: '  ' }],
    ['닉네임 13자 (AC-01-2, BR-16)', { nickname: '가'.repeat(13) }],
    ['닉네임 없음', { nickname: undefined }],
    ['닉네임이 숫자', { nickname: 123 }],
  ])('SC-01 거부: %s → 400, 회원 행 없음', async (_label, over) => {
    const res = await signup(validSignup(over));
    expect(res.status).toBe(400);
    expect(res.body).toEqual(VALIDATION);
    expect(await memberCount()).toBe(0);
  });

  it('SC-01 거부: 중복 아이디 → 409 LOGIN_ID_TAKEN, 회원 행 수 그대로 (AC-01-4)', async () => {
    await createMember({ loginId: 'hayun01' });
    const res = await signup(validSignup());
    expect(res.status).toBe(409);
    expect(res.body).toEqual(err('LOGIN_ID_TAKEN', '이미 쓰는 아이디예요.'));
    expect(await memberCount()).toBe(1);
  });

  it('SC-01 성공: 닉네임 12자 (BR-16 경계)', async () => {
    const nickname = '가'.repeat(12);
    const res = await signup(validSignup({ nickname }));
    expect(res.status).toBe(201);
    expect(res.body.nickname).toBe(nickname);
  });

  it('SC-01 성공: 다른 회원과 같은 닉네임 (BR-16, PA-10)', async () => {
    await createMember({ nickname: '하윤' });
    const res = await signup(validSignup({ nickname: '하윤' }));
    expect(res.status).toBe(201);
    expect(await memberCount()).toBe(2);
  });

  it('SC-01 / AC-14-2 / BR-01 / BR-12: 본문의 role:"ADMIN"·status:"APPROVED"는 무시하고 LEARNER/PENDING으로 만든다', async () => {
    const res = await signup(
      validSignup({ role: 'ADMIN', status: 'APPROVED' }),
    );
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ role: 'LEARNER', status: 'PENDING' });
    const { rows } = await pool.query(
      "SELECT count(*)::int AS n FROM member WHERE role = 'ADMIN' OR status = 'APPROVED'",
    );
    expect(rows[0].n).toBe(0);
  });

  it.each([
    ['아이디 3자', { loginId: 'abc' }],
    ['아이디 21자', { loginId: 'a'.repeat(21) }],
    ['아이디 대문자', { loginId: 'Hayun01' }],
    ['아이디 특수문자', { loginId: 'hayun_01' }],
    ['아이디가 숫자', { loginId: 12345 }],
    ['아이디 없음', { loginId: undefined }],
    ['비밀번호 7자', { password: 'a'.repeat(7) }],
    ['비밀번호 73자', { password: 'a'.repeat(73) }],
    ['비밀번호가 숫자', { password: 12345678 }],
    ['비밀번호 없음', { password: undefined }],
  ])('AC-01-6: %s → 400, 회원 행 없음', async (_label, over) => {
    const res = await signup(validSignup(over));
    expect(res.status).toBe(400);
    expect(res.body).toEqual(VALIDATION);
    expect(await memberCount()).toBe(0);
  });

  it.each([
    ['아이디 4자', { loginId: 'abcd' }],
    ['아이디 20자', { loginId: 'a1'.repeat(10) }],
    ['비밀번호 8자', { password: 'a'.repeat(8) }],
    ['비밀번호 72자', { password: 'a'.repeat(72) }],
  ])('AC-01-6 경계 성공: %s → 201', async (_label, over) => {
    const res = await signup(validSignup(over));
    expect(res.status).toBe(201);
  });

  it('본문 없는 가입 요청 → 400', async () => {
    const res = await api('POST', '/api/auth/signup');
    expect(res.status).toBe(400);
    expect(res.body).toEqual(VALIDATION);
  });
});

describe('BE-04 POST /api/auth/login (FR-02, SC-04)', () => {
  const INVALID = err(
    'INVALID_CREDENTIALS',
    '아이디 또는 비밀번호가 맞지 않아요.',
  );
  const loginReq = (loginId: unknown, password: unknown) =>
    api('POST', '/api/auth/login', { body: { loginId, password } });

  it('SC-04 / BR-02 / AC-02-3: 비밀번호가 틀리면 PENDING·APPROVED·없는 아이디 모두 같은 401', async () => {
    await createMember({ loginId: 'pending1', status: 'PENDING' });
    await createMember({ loginId: 'approved1', status: 'APPROVED' });
    const results = [
      await loginReq('pending1', 'wrongpass1'),
      await loginReq('approved1', 'wrongpass1'),
      await loginReq('nobody99', DEFAULT_PASSWORD),
    ];
    for (const res of results) {
      expect(res.status).toBe(401);
      expect(res.body).toEqual(INVALID);
      expect(res.headers.get('set-cookie')).toBeNull();
    }
    expect(await authSessionCount()).toBe(0);
  });

  it('SC-04 / BR-02 / AC-02-2: 비밀번호가 맞아도 PENDING → 403 MEMBER_PENDING "승인 대기 중이에요."', async () => {
    await createMember({ loginId: 'pending1', status: 'PENDING' });
    const res = await loginReq('pending1', DEFAULT_PASSWORD);
    expect(res.status).toBe(403);
    expect(res.body).toEqual(err('MEMBER_PENDING', '승인 대기 중이에요.'));
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(await authSessionCount()).toBe(0);
  });

  it('SC-04 / AC-02-2: 비밀번호가 맞아도 REJECTED → 403 MEMBER_REJECTED "가입이 거절됐어요."', async () => {
    await createMember({ loginId: 'rejected1', status: 'REJECTED' });
    const res = await loginReq('rejected1', DEFAULT_PASSWORD);
    expect(res.status).toBe(403);
    expect(res.body).toEqual(err('MEMBER_REJECTED', '가입이 거절됐어요.'));
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(await authSessionCount()).toBe(0);
  });

  it('SC-04 / AC-02-1: APPROVED → 200 Member, HttpOnly sid 쿠키, DB에는 sha256(token)과 now+14일만 저장', async () => {
    fixTime(T);
    const m = await createMember({ loginId: 'approved1', nickname: '민준' });
    const res = await loginReq('approved1', DEFAULT_PASSWORD);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: m.id,
      loginId: 'approved1',
      nickname: '민준',
      role: 'LEARNER',
      status: 'APPROVED',
    });

    const setCookie = res.headers.get('set-cookie') ?? '';
    expect(setCookie).toMatch(/^sid=[A-Za-z0-9_-]{43};/);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Path=/');
    expect(setCookie).toContain(`Max-Age=${14 * 24 * 3600}`);
    expect(setCookie).not.toContain('Secure'); // vitest env COOKIE_SECURE=false
    expect(setCookie).not.toMatch(/Domain=/i);

    const token = setCookie.slice('sid='.length, setCookie.indexOf(';'));
    const { rows } = await pool.query(
      'SELECT member_id::text, token_hash, expires_at FROM auth_session',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].member_id).toBe(m.id);
    expect(rows[0].token_hash).toBe(
      createHash('sha256').update(token).digest('hex'),
    );
    expect(rows[0].token_hash).not.toBe(token);
    expect(rows[0].expires_at.toISOString()).toBe(
      new Date(Date.parse(T) + 14 * DAY_MS).toISOString(),
    );
  });

  it('로그인할 때마다 새 토큰을 발급한다', async () => {
    const m = await createMember();
    const a = await login(m.loginId);
    const b = await login(m.loginId);
    expect(a).not.toBe(b);
    expect(await authSessionCount()).toBe(2);
  });

  it.each([
    ['아이디가 숫자', 12345, DEFAULT_PASSWORD],
    ['비밀번호 없음', 'approved1', undefined],
    ['비밀번호가 객체', 'approved1', { x: 1 }],
  ])('loginId·password가 문자열이 아니면 400 (%s)', async (_l, id, pw) => {
    const res = await loginReq(id, pw);
    expect(res.status).toBe(400);
    expect(res.body).toEqual(VALIDATION);
  });

  it('본문 없는 로그인 요청 → 400', async () => {
    const res = await api('POST', '/api/auth/login');
    expect(res.status).toBe(400);
  });
});

describe('BE-04 GET /api/me와 requireLogin (NFR-05, 원칙 5.3)', () => {
  it('로그인 쿠키로 내 정보 200', async () => {
    const m = await createLoggedIn({ nickname: '서연' });
    const res = await api('GET', '/api/me', { cookie: m.cookie });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: m.id,
      loginId: m.loginId,
      nickname: '서연',
      role: 'LEARNER',
      status: 'APPROVED',
    });
  });

  it('다른 쿠키와 섞여 있어도 sid를 찾는다', async () => {
    const m = await createLoggedIn();
    const res = await api('GET', '/api/me', {
      cookie: `theme=dark; ${m.cookie}; lang=ko`,
    });
    expect(res.status).toBe(200);
  });

  it.each([
    ['쿠키 없음', undefined],
    ['위조 토큰', 'sid=forged-token-value'],
    ['빈 sid', 'sid='],
    ['sid가 아닌 쿠키만', 'other=abc'],
  ])('%s → 401 UNAUTHENTICATED', async (_label, cookie) => {
    await createLoggedIn();
    const res = await api('GET', '/api/me', { cookie });
    expect(res.status).toBe(401);
    expect(res.body).toEqual(UNAUTH);
  });

  it('AC-02-4: 로그인 후 14일 − 1초는 200, 14일이 지나면 401', async () => {
    fixTime(T);
    const m = await createLoggedIn();
    const at = (ms: number) => vi.setSystemTime(new Date(Date.parse(T) + ms));

    at(14 * DAY_MS - 1000);
    expect((await api('GET', '/api/me', { cookie: m.cookie })).status).toBe(
      200,
    );
    at(14 * DAY_MS); // expires_at > now 이므로 정각에 만료
    expect((await api('GET', '/api/me', { cookie: m.cookie })).status).toBe(
      401,
    );
    at(14 * DAY_MS + 1000);
    const res = await api('GET', '/api/me', { cookie: m.cookie });
    expect(res.status).toBe(401);
    expect(res.body).toEqual(UNAUTH);
  });

  it.each(['REJECTED', 'PENDING'] as const)(
    '원칙 5.3: 로그인 뒤 상태가 %s로 바뀌면 다음 요청은 401',
    async (status) => {
      const m = await createLoggedIn();
      await pool.query('UPDATE member SET status = $1 WHERE id = $2', [
        status,
        m.id,
      ]);
      const res = await api('GET', '/api/me', { cookie: m.cookie });
      expect(res.status).toBe(401);
      expect(res.body).toEqual(UNAUTH);
    },
  );
});

describe('BE-04 POST /api/auth/logout (SA-05)', () => {
  it('SA-05: 로그아웃 204, auth_session 삭제, 쿠키 제거, 이후 보호 API 401', async () => {
    const m = await createLoggedIn();
    const res = await api('POST', '/api/auth/logout', { cookie: m.cookie });
    expect(res.status).toBe(204);
    expect(res.body).toBeNull();
    const setCookie = res.headers.get('set-cookie') ?? '';
    expect(setCookie).toMatch(/^sid=;/);
    expect(setCookie).toContain('Expires=Thu, 01 Jan 1970');
    expect(setCookie).toContain('Path=/');
    expect(await authSessionCount()).toBe(0);

    const me = await api('GET', '/api/me', { cookie: m.cookie });
    expect(me.status).toBe(401);
    expect(me.body).toEqual(UNAUTH);
  });

  it('로그아웃은 해당 토큰만 지운다 (다른 기기 로그인 유지)', async () => {
    const m = await createLoggedIn();
    const other = await login(m.loginId);
    await api('POST', '/api/auth/logout', { cookie: m.cookie });
    expect(await authSessionCount()).toBe(1);
    expect((await api('GET', '/api/me', { cookie: other })).status).toBe(200);
  });

  it('SA-05: 미로그인 로그아웃 → 401', async () => {
    const res = await api('POST', '/api/auth/logout');
    expect(res.status).toBe(401);
    expect(res.body).toEqual(UNAUTH);
  });
});

describe('BE-04 로그 (NFR-07, 원칙 5.7)', () => {
  it('가입·로그인·me·로그아웃 로그에 비밀번호·토큰·쿠키가 남지 않는다', async () => {
    const logs = captureLogs();
    const password = 'SecretPw!2345';
    await signup(validSignup({ loginId: 'loguser1', password }));
    await pool.query(
      "UPDATE member SET status = 'APPROVED' WHERE login_id = 'loguser1'",
    );
    const cookie = await login('loguser1', password);
    const token = cookie.slice('sid='.length);
    await api('GET', '/api/me', { cookie });
    await api('POST', '/api/auth/logout', { cookie });
    await vi.waitFor(() => {
      expect(
        logs.lines().filter((l) => l.event === 'http_request'),
      ).toHaveLength(4);
    });
    const raw = logs.raw();
    expect(raw).not.toContain(password);
    expect(raw).not.toContain(token);
    expect(raw).not.toContain(hashToken(token));
    expect(raw).not.toContain('sid=');
    expect(raw).not.toContain('scrypt:');
  });
});

describe('BE-04 비밀번호·토큰 해시 (NFR-06, 원칙 5.3)', () => {
  it('hashPassword는 솔트가 달라 같은 비밀번호도 다른 해시, verifyPassword는 맞을 때만 true', async () => {
    const a = await hashPassword(DEFAULT_PASSWORD);
    const b = await hashPassword(DEFAULT_PASSWORD);
    expect(a).not.toBe(b);
    expect(await verifyPassword(DEFAULT_PASSWORD, a)).toBe(true);
    expect(await verifyPassword('wrongpass1', a)).toBe(false);
  });

  it.each([
    ['빈 문자열', ''],
    ['접두어 다름', 'bcrypt:00:00'],
    ['구획 부족', 'scrypt:abcd'],
    ['16진이 아님', 'scrypt:zz:zz'],
    ['해시 길이 다름', 'scrypt:00112233445566778899aabbccddeeff:abcd'],
  ])('verifyPassword: 형식이 깨진 저장값(%s)은 false', async (_l, stored) => {
    expect(await verifyPassword(DEFAULT_PASSWORD, stored)).toBe(false);
  });

  it('hashToken은 sha256 hex', () => {
    expect(hashToken('abc')).toBe(
      createHash('sha256').update('abc').digest('hex'),
    );
  });
});

describe('BE-04 requireRole·currentMember (SC-18 기반)', () => {
  let server: Server;
  let base = '';
  beforeAll(async () => {
    const mini = express();
    mini.get(
      '/admin-only',
      requireRole('ADMIN'),
      (_req: Request, res: Response) => {
        res.json(currentMember(res));
      },
    );
    mini.use(errorHandler);
    server = mini.listen(0);
    await once(server, 'listening');
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    server.close();
  });
  const get = async (cookie?: string) => {
    const res = await fetch(`${base}/admin-only`, {
      headers: cookie ? { cookie, origin: ORIGIN } : { origin: ORIGIN },
    });
    return { status: res.status, body: await res.json() };
  };

  it('역할이 맞으면 통과하고 currentMember가 회원을 준다', async () => {
    const m = await createLoggedIn({ role: 'ADMIN' });
    const res = await get(m.cookie);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: m.id, role: 'ADMIN' });
  });

  it('역할이 다르면 403 FORBIDDEN', async () => {
    const m = await createLoggedIn();
    const res = await get(m.cookie);
    expect(res.status).toBe(403);
    expect(res.body).toEqual(err('FORBIDDEN', '권한이 없어요.'));
  });

  it('로그인하지 않으면 역할 검사 전에 401', async () => {
    const res = await get();
    expect(res.status).toBe(401);
    expect(res.body).toEqual(UNAUTH);
  });

  it('currentMember: res.locals.member가 없으면 AppError UNAUTHENTICATED', () => {
    let caught: unknown;
    try {
      currentMember({ locals: {} } as unknown as Response);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(AppError);
    expect((caught as AppError).code).toBe('UNAUTHENTICATED');
  });
});
