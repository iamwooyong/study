import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  onTestFinished,
  vi,
} from 'vitest';
import { app } from '../src/app.ts';
import { pool } from '../src/db.ts';
import type {
  DifficultyLevel,
  MemberRole,
  MemberStatus,
  SessionStatus,
  Speaker,
  TargetLanguage,
  ThemeType,
} from '../src/domain/enums.ts';
import { hashPassword } from '../src/features/auth/service.ts';

// ---- W1 (BE-02) ----

/** vitest.config의 CORS_ORIGINS와 같은 값 */
export const ORIGIN = 'http://localhost:5173';

let server: Server | undefined;
let baseUrl = '';

/** 파일 단위로 app을 띄우고, 테스트마다 DB를 비운다. */
export function useTestApp(): void {
  beforeAll(async () => {
    server = app.listen(0);
    await once(server, 'listening');
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  beforeEach(async () => {
    await resetDb();
  });
  afterEach(() => {
    // vi.restoreAllMocks()는 하지 않는다 (vi.mock 모듈 유지)
    vi.useRealTimers();
  });
  afterAll(async () => {
    server?.close();
    await pool.end();
  });
}

/** schema_migrations는 절대 비우지 않는다. */
export async function resetDb(): Promise<void> {
  await pool.query(
    'TRUNCATE auth_session, correction, stamp, learning_report, utterance, learning_session, theme, member RESTART IDENTITY CASCADE',
  );
}

// biome-ignore lint/suspicious/noExplicitAny: 응답 본문은 테스트마다 모양이 달라 단언으로 검증한다
export type ApiResponse = { status: number; headers: Headers; body: any };

export async function api(
  method: 'GET' | 'POST' | 'PATCH' | 'OPTIONS',
  path: string,
  opts: {
    body?: unknown;
    cookie?: string;
    origin?: string | null;
    contentType?: string | null;
  } = {},
): Promise<ApiResponse> {
  const headers: Record<string, string> = {};
  const origin = opts.origin === undefined ? ORIGIN : opts.origin;
  if (origin !== null) headers.origin = origin;
  const contentType =
    opts.contentType === undefined
      ? method === 'POST' || method === 'PATCH'
        ? 'application/json'
        : null
      : opts.contentType;
  if (contentType !== null) headers['content-type'] = contentType;
  if (opts.cookie !== undefined) headers.cookie = opts.cookie;
  // Uint8Array로 보내야 fetch가 Content-Type을 멋대로 붙이지 않는다
  const body =
    opts.body === undefined
      ? undefined
      : new TextEncoder().encode(JSON.stringify(opts.body));
  const res = await fetch(`${baseUrl}${path}`, { method, headers, body });
  const text = await res.text();
  return {
    status: res.status,
    headers: res.headers,
    body: text === '' ? null : JSON.parse(text),
  };
}

/** console.log를 가로챈다. 테스트가 끝나면 자동으로 원래대로 돌린다. */
export function captureLogs(): {
  lines(): Record<string, unknown>[];
  raw(): string;
} {
  const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
  onTestFinished(() => spy.mockRestore());
  const raw = () => spy.mock.calls.map((c) => String(c[0])).join('\n');
  return {
    raw,
    lines: () =>
      spy.mock.calls.map(
        (c) => JSON.parse(String(c[0])) as Record<string, unknown>,
      ),
  };
}

// ---- W2 (BE-04) ----

export const DEFAULT_PASSWORD = 'password123';

let memberSeq = 0;
let defaultHash: Promise<string> | undefined;

/** SQL로 회원을 직접 만든다. 기본값 LEARNER/APPROVED. */
export async function createMember(
  opts: {
    loginId?: string;
    password?: string;
    nickname?: string;
    role?: MemberRole;
    status?: MemberStatus;
    signedUpAt?: Date;
  } = {},
): Promise<{ id: string; loginId: string; password: string }> {
  const password = opts.password ?? DEFAULT_PASSWORD;
  // scrypt는 느리므로 기본 비밀번호 해시는 한 번만 만든다
  if (password === DEFAULT_PASSWORD && defaultHash === undefined) {
    defaultHash = hashPassword(DEFAULT_PASSWORD);
  }
  const hash =
    password === DEFAULT_PASSWORD
      ? await (defaultHash as Promise<string>)
      : await hashPassword(password);
  const loginId = opts.loginId ?? `user${++memberSeq}`;
  const at = opts.signedUpAt ?? new Date();
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO member (login_id, password_hash, nickname, role, status, consent_agreed_at, signed_up_at)
     VALUES ($1, $2, $3, $4, $5, $6, $6) RETURNING id`,
    [
      loginId,
      hash,
      opts.nickname ?? '학습자',
      opts.role ?? 'LEARNER',
      opts.status ?? 'APPROVED',
      at,
    ],
  );
  return { id: (rows[0] as { id: string }).id, loginId, password };
}

/** 로그인해 'sid=<token>' 쿠키 문자열을 돌려준다. 200이 아니면 throw. */
export async function login(
  loginId: string,
  password: string = DEFAULT_PASSWORD,
): Promise<string> {
  const res = await api('POST', '/api/auth/login', {
    body: { loginId, password },
  });
  const setCookie = res.headers.get('set-cookie');
  if (res.status !== 200 || setCookie === null) {
    throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return setCookie.split(';')[0] as string;
}

export async function createLoggedIn(
  opts: Omit<NonNullable<Parameters<typeof createMember>[0]>, 'status'> = {},
): Promise<{ id: string; loginId: string; cookie: string }> {
  const m = await createMember({ ...opts, status: 'APPROVED' });
  return {
    id: m.id,
    loginId: m.loginId,
    cookie: await login(m.loginId, m.password),
  };
}

// ---- W4 (BE-07) ----

/** SQL로 테마를 만들고 id를 돌려준다. 기본 PRESET. */
export async function createTheme(
  name: string,
  type: ThemeType = 'PRESET',
): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    'INSERT INTO theme (name, type) VALUES ($1, $2) RETURNING id',
    [name, type],
  );
  return (rows[0] as { id: string }).id;
}

/** SQL로 학습 세션을 만든다. themeId가 없으면 PRESET '여행'을 만들어 쓴다. */
export async function createSession(
  memberId: string,
  opts: {
    status?: SessionStatus;
    themeId?: string;
    targetLanguage?: TargetLanguage;
    difficultyLevel?: DifficultyLevel;
    startedAt?: Date;
    endedAt?: Date | null;
  } = {},
): Promise<string> {
  const status = opts.status ?? 'IN_PROGRESS';
  const startedAt = opts.startedAt ?? new Date();
  const endedAt =
    opts.endedAt !== undefined
      ? opts.endedAt
      : status === 'COMPLETED'
        ? startedAt
        : null;
  const themeId = opts.themeId ?? (await createTheme('여행'));
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO learning_session (member_id, target_language, difficulty_level, theme_id, status, started_at, ended_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [
      memberId,
      opts.targetLanguage ?? 'EN',
      opts.difficultyLevel ?? 'KINDERGARTEN',
      themeId,
      status,
      startedAt,
      endedAt,
    ],
  );
  return (rows[0] as { id: string }).id;
}

/** SQL로 발화 count개를 넣고 id를 순서대로 돌려준다. 텍스트는 'utterance 1'부터. */
export async function addUtterances(
  sessionId: string,
  count: number,
  speaker: Speaker = 'LEARNER',
  spokenAt: Date = new Date(),
): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 1; i <= count; i++) {
    const { rows } = await pool.query<{ id: string }>(
      'INSERT INTO utterance (session_id, speaker, text, spoken_at) VALUES ($1, $2, $3, $4) RETURNING id',
      [sessionId, speaker, `utterance ${i}`, spokenAt],
    );
    ids.push((rows[0] as { id: string }).id);
  }
  return ids;
}
