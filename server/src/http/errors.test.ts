import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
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
import {
  AppError,
  ERROR_MESSAGES,
  ERROR_STATUS,
  type ErrorCode,
  errorHandler,
  ID_PATTERN,
  notFoundHandler,
  parseIdParam,
  UNIQUE_VIOLATION_CODES,
} from './errors.ts';

// 원칙 3.4 · 계획 1.2 표 (기대값을 하드코딩해 구현과 독립적으로 검증)
const TABLE: [ErrorCode, number, string][] = [
  ['VALIDATION_ERROR', 400, '입력값을 확인해 주세요.'],
  ['INVALID_CREDENTIALS', 401, '아이디 또는 비밀번호가 맞지 않아요.'],
  ['UNAUTHENTICATED', 401, '로그인이 필요해요.'],
  ['MEMBER_PENDING', 403, '승인 대기 중이에요.'],
  ['MEMBER_REJECTED', 403, '가입이 거절됐어요.'],
  ['FORBIDDEN', 403, '권한이 없어요.'],
  ['ORIGIN_NOT_ALLOWED', 403, '허용되지 않은 출처예요.'],
  ['NOT_FOUND', 404, '찾을 수 없어요.'],
  ['LOGIN_ID_TAKEN', 409, '이미 쓰는 아이디예요.'],
  ['MEMBER_NOT_PENDING', 409, '승인 대기 중인 회원이 아니에요.'],
  ['SESSION_ALREADY_IN_PROGRESS', 409, '진행 중인 학습이 있어요.'],
  ['SESSION_NOT_IN_PROGRESS', 409, '이미 끝난 학습이에요.'],
  ['PARTNER_REPLY_FAILED', 502, '응답을 받지 못했어요. 다시 말해 주세요.'],
  ['TTS_FAILED', 502, '음성을 만들지 못했어요.'],
  ['TTS_UNAVAILABLE', 503, '고품질 음성을 쓸 수 없어요.'],
  ['INTERNAL_ERROR', 500, '잠시 후 다시 시도해 주세요.'],
];

function pgError(code: string, constraint?: string, detail?: string) {
  const e = new pg.DatabaseError('pg failure', 0, 'error');
  e.code = code;
  e.constraint = constraint;
  e.detail = detail;
  return e;
}

// 던질 오류를 요청마다 바꿔 끼운다
let toThrow: () => unknown = () => new Error('boom');

const mini = express();
mini.use((_req, res, next) => {
  res.locals.reqId = 'req-test-1';
  next();
});
mini.use(express.json({ limit: '1kb' }));
mini.get('/app-error/:code', (req) => {
  throw new AppError(req.params.code as ErrorCode);
});
mini.post('/json', (_req, res) => {
  res.json({ ok: true });
});
mini.get('/throw', () => {
  throw toThrow();
});
mini.get('/id/:id', (req, res) => {
  res.json({ id: parseIdParam(req.params.id) });
});
mini.get('/late', (_req, res, next) => {
  res.status(200);
  res.write('partial');
  next(new Error('after headers'));
});
mini.use(notFoundHandler);
mini.use(errorHandler);

let server: Server;
let baseUrl: string;
beforeAll(async () => {
  server = mini.listen(0);
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.close();
});
afterEach(() => {
  vi.restoreAllMocks();
});

type ErrorBody = { error: { code: string; message: string } };

async function get(path: string) {
  const res = await fetch(`${baseUrl}${path}`);
  return { status: res.status, body: (await res.json()) as ErrorBody };
}

function spyLog() {
  return vi.spyOn(console, 'log').mockImplementation(() => {});
}
function loggedLines(spy: ReturnType<typeof spyLog>) {
  return spy.mock.calls.map(
    (c) => JSON.parse(String(c[0])) as Record<string, unknown>,
  );
}

describe('BE-02 errors.ts 오류 코드 표 (원칙 3.4)', () => {
  it('코드는 정확히 16개이고 표와 같다', () => {
    expect(Object.keys(ERROR_STATUS).sort()).toEqual(
      TABLE.map(([c]) => c).sort(),
    );
    expect(Object.keys(ERROR_MESSAGES).sort()).toEqual(
      TABLE.map(([c]) => c).sort(),
    );
  });

  it.each(TABLE)(
    'AppError(%s) → %i, 고정 메시지',
    async (code, status, msg) => {
      const res = await get(`/app-error/${code}`);
      expect(res.status).toBe(status);
      expect(res.body).toEqual({ error: { code, message: msg } });
    },
  );

  it('AppError는 Error이고 code와 cause를 가진다', () => {
    const cause = new Error('root');
    const e = new AppError('FORBIDDEN', { cause });
    expect(e).toBeInstanceOf(Error);
    expect(e.code).toBe('FORBIDDEN');
    expect(e.cause).toBe(cause);
    expect(new AppError('NOT_FOUND').code).toBe('NOT_FOUND');
  });
});

describe('BE-02 errors.ts 23505 유니크 위반 매핑', () => {
  it('매핑은 두 제약뿐이다', () => {
    expect(UNIQUE_VIOLATION_CODES).toEqual({
      member_login_id_key: 'LOGIN_ID_TAKEN',
      learning_session_one_in_progress_per_member:
        'SESSION_ALREADY_IN_PROGRESS',
    });
  });

  it.each([
    ['member_login_id_key', 'LOGIN_ID_TAKEN', '이미 쓰는 아이디예요.'],
    [
      'learning_session_one_in_progress_per_member',
      'SESSION_ALREADY_IN_PROGRESS',
      '진행 중인 학습이 있어요.',
    ],
  ])('23505 + %s → 409 %s', async (constraint, code, message) => {
    toThrow = () => pgError('23505', constraint);
    const res = await get('/throw');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: { code, message } });
  });

  it('그 밖의 23505(stamp 등)는 500이고 pg detail을 로그에 남기지 않는다 (원칙 5.7)', async () => {
    const spy = spyLog();
    toThrow = () =>
      pgError('23505', 'stamp_member_id_study_date_key', 'Key=(SECRET_ROW)');
    const res = await get('/throw');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    const raw = spy.mock.calls.map((c) => String(c[0])).join('\n');
    expect(raw).toContain('unhandled_error');
    expect(raw).not.toContain('SECRET_ROW');
  });

  it('constraint 없는 23505와 다른 pg 코드도 500', async () => {
    spyLog();
    toThrow = () => pgError('23505');
    expect((await get('/throw')).status).toBe(500);
    toThrow = () => pgError('22P02');
    expect((await get('/throw')).status).toBe(500);
  });
});

describe('BE-02 errors.ts body-parser 오류', () => {
  it('깨진 JSON(entity.parse.failed) → 400 VALIDATION_ERROR', async () => {
    const res = await fetch(`${baseUrl}/json`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{bad',
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: { code: 'VALIDATION_ERROR', message: '입력값을 확인해 주세요.' },
    });
  });

  it('크기 초과(entity.too.large) → 413 VALIDATION_ERROR', async () => {
    const res = await fetch(`${baseUrl}/json`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ s: 'a'.repeat(2000) }),
    });
    expect(res.status).toBe(413);
    expect(((await res.json()) as ErrorBody).error.code).toBe(
      'VALIDATION_ERROR',
    );
  });
});

describe('BE-02 errors.ts 예상 밖 오류 → 500 고정 메시지', () => {
  it('일반 Error → 500 INTERNAL_ERROR, 내부 메시지 미노출, unhandled_error 로그', async () => {
    const spy = spyLog();
    toThrow = () => new TypeError('SECRET_INTERNAL');
    const res = await get('/throw');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: '잠시 후 다시 시도해 주세요.' },
    });
    expect(JSON.stringify(res.body)).not.toContain('SECRET_INTERNAL');
    const line = loggedLines(spy).find((l) => l.event === 'unhandled_error');
    expect(line).toMatchObject({
      level: 'error',
      reqId: 'req-test-1',
      name: 'TypeError',
      message: 'SECRET_INTERNAL',
    });
    expect(typeof line?.stack).toBe('string');
  });

  it('Error가 아닌 값을 던져도 500', async () => {
    spyLog();
    toThrow = () => 'just a string';
    const res = await get('/throw');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
  });

  it('응답 헤더가 이미 나갔으면 next(err)로 넘기고 JSON을 다시 쓰지 않는다', async () => {
    const spy = spyLog();
    const res = await fetch(`${baseUrl}/late`);
    expect(res.status).toBe(200);
    const body = await res.text().catch(() => 'partial');
    expect(body).not.toContain('INTERNAL_ERROR');
    expect(loggedLines(spy).some((l) => l.event === 'unhandled_error')).toBe(
      false,
    );
  });
});

describe('BE-02 notFoundHandler와 parseIdParam (4장 결정 4)', () => {
  it('매칭 없는 경로 → 404 NOT_FOUND JSON', async () => {
    const res = await get('/nowhere');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: 'NOT_FOUND', message: '찾을 수 없어요.' },
    });
  });

  it('parseIdParam: 숫자 1~18자리는 그대로 돌려준다', async () => {
    expect(parseIdParam('1')).toBe('1');
    expect(parseIdParam('9'.repeat(18))).toBe('9'.repeat(18));
    expect((await get('/id/42')).body).toEqual({ id: '42' });
  });

  it.each(['abc', '', '-1', '1.5', '9'.repeat(19)])(
    'parseIdParam(%j) → AppError NOT_FOUND',
    (raw) => {
      expect(() => parseIdParam(raw)).toThrow(
        expect.objectContaining({ code: 'NOT_FOUND' }),
      );
    },
  );

  it('형식이 틀린 id 경로 → 404 (22P02로 500이 나지 않음)', async () => {
    const res = await get('/id/abc');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('ID_PATTERN은 1~18자리 숫자', () => {
    expect(ID_PATTERN.test('123')).toBe(true);
    expect(ID_PATTERN.test('1'.repeat(19))).toBe(false);
    expect(ID_PATTERN.test('12a')).toBe(false);
  });
});
