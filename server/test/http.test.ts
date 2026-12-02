import { describe, expect, it, vi } from 'vitest';
import { api, captureLogs, useTestApp } from './helpers.ts';

useTestApp();

type Logs = ReturnType<typeof captureLogs>;

/** 요청 로그는 res 'finish' 뒤에 남으므로 나타날 때까지 기다린다. */
async function httpLines(logs: Logs) {
  await vi.waitFor(() => {
    expect(logs.lines().some((l) => l.event === 'http_request')).toBe(true);
  });
  return logs.lines().filter((l) => l.event === 'http_request');
}

describe('BE-02 GET /api/health', () => {
  it('로컬 health 200 {status:"ok"} (SELECT 1 성공)', async () => {
    const res = await api('GET', '/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

describe('BE-02 요청 로그 http_request (NFR-02, 원칙 5.7)', () => {
  it('요청 로그에 쿠키·요청 본문·토큰이 남지 않는다 (원칙 5.7)', async () => {
    const logs = captureLogs();
    const res = await api('POST', '/api/anything', {
      cookie: 'sid=SECRET_TOKEN',
      body: { password: 'SECRET_PW' },
    });
    expect(res.status).toBe(404);
    const lines = await httpLines(logs);
    const raw = logs.raw();
    expect(raw).not.toContain('SECRET_TOKEN');
    expect(raw).not.toContain('SECRET_PW');
    expect(raw).not.toContain('sid=');
    expect(lines).toHaveLength(1);
    const line = lines[0] as Record<string, unknown>;
    expect(line).toMatchObject({
      level: 'info',
      method: 'POST',
      path: '(unmatched)',
      status: 404,
    });
    expect(typeof line.durationMs).toBe('number');
    expect(line.durationMs as number).toBeGreaterThanOrEqual(0);
    expect(line.reqId).toMatch(/^[0-9a-f-]{36}$/);
    expect(line).not.toHaveProperty('memberId');
  });

  it('path는 라우트 패턴이고 쿼리스트링을 제외한다', async () => {
    const logs = captureLogs();
    await api('GET', '/api/health?token=SECRET_Q');
    const [line] = await httpLines(logs);
    expect(line).toMatchObject({
      method: 'GET',
      path: '/api/health',
      status: 200,
    });
    expect(logs.raw()).not.toContain('SECRET_Q');
  });

  it('요청마다 reqId가 다르다', async () => {
    const logs = captureLogs();
    await api('GET', '/api/health');
    await api('GET', '/api/health');
    await vi.waitFor(() => {
      expect(
        logs.lines().filter((l) => l.event === 'http_request'),
      ).toHaveLength(2);
    });
    const ids = logs
      .lines()
      .filter((l) => l.event === 'http_request')
      .map((l) => l.reqId);
    expect(new Set(ids).size).toBe(2);
  });

  it('CSRF로 거부된 요청도 403으로 로그를 남기고 본문은 남기지 않는다', async () => {
    const logs = captureLogs();
    await api('POST', '/api/auth/login', {
      origin: null,
      body: { password: 'SECRET_PW2' },
    });
    const [line] = await httpLines(logs);
    expect(line).toMatchObject({ method: 'POST', status: 403 });
    expect(logs.raw()).not.toContain('SECRET_PW2');
  });
});
