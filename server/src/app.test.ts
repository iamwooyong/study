import { describe, expect, it } from 'vitest';
import { api, useTestApp } from '../test/helpers.ts';
import { app } from './app.ts';

useTestApp();

describe('app', () => {
  it('trust proxy = 1', () => {
    expect(app.get('trust proxy')).toBe(1);
  });

  it('16kb 초과 JSON → 413 VALIDATION_ERROR (4장 결정 3)', async () => {
    const res = await api('POST', '/anything', {
      body: { s: 'a'.repeat(17_000) },
    });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('작은 JSON → 라우트 없으므로 404 NOT_FOUND JSON', async () => {
    const res = await api('POST', '/anything', { body: { s: 'a' } });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: 'NOT_FOUND', message: '찾을 수 없어요.' },
    });
  });

  it('본문 없는 POST라도 content-type: application/json이면 CSRF 통과 → 404 (4장 결정 2)', async () => {
    const res = await api('POST', '/anything');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('정적 파일을 서빙하지 않는다', async () => {
    const res = await api('GET', '/package.json');
    expect(res.status).toBe(404);
  });
});
