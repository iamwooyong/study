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
