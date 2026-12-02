import { describe, expect, it } from 'vitest';
import { createOriginCheck, isAllowedOrigin } from '../src/http/cors.ts';
import { api, ORIGIN, useTestApp } from './helpers.ts';

useTestApp();

const EVIL = 'https://evil.example.com';

describe('BE-02 cors 기본 4건 (NFR-09, 원칙 5.10)', () => {
  it('허용 출처 GET → ACAO=origin, ACAC=true, Vary: Origin', async () => {
    const res = await api('GET', '/api/health');
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(res.headers.get('access-control-allow-credentials')).toBe('true');
    expect(res.headers.get('vary')).toMatch(/origin/i);
  });

  it('미허용 출처 GET → CORS 헤더 없음', async () => {
    const res = await api('GET', '/api/health', { origin: EVIL });
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(res.headers.get('access-control-allow-credentials')).toBeNull();
  });

  it('Origin 없는 GET → CORS 헤더 없음, 요청은 처리', async () => {
    const res = await api('GET', '/api/health', { origin: null });
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('미허용 출처 POST → 403 ORIGIN_NOT_ALLOWED (CSRF)', async () => {
    const res = await api('POST', '/api/auth/login', {
      origin: EVIL,
      body: { loginId: 'a', password: 'b' },
    });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: { code: 'ORIGIN_NOT_ALLOWED', message: '허용되지 않은 출처예요.' },
    });
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('Origin 없는 POST → 403 ORIGIN_NOT_ALLOWED (CSRF)', async () => {
    const res = await api('POST', '/api/auth/login', {
      origin: null,
      body: { loginId: 'a', password: 'b' },
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ORIGIN_NOT_ALLOWED');
  });

  it('미허용 출처 PATCH → 403 ORIGIN_NOT_ALLOWED (CSRF, 4장 결정 1)', async () => {
    const res = await api('PATCH', '/api/me/nickname', {
      origin: EVIL,
      body: { nickname: 'x' },
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ORIGIN_NOT_ALLOWED');
  });

  it('허용 출처 OPTIONS → 204와 Allow-Methods·Allow-Headers·Max-Age', async () => {
    const res = await api('OPTIONS', '/api/auth/login');
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(res.headers.get('access-control-allow-methods')).toBe(
      'GET, POST, PATCH',
    );
    expect(res.headers.get('access-control-allow-headers')).toBe(
      'Content-Type',
    );
    expect(res.headers.get('access-control-max-age')).toBe('600');
    expect(res.body).toBeNull();
  });

  it('미허용 출처 OPTIONS → 허용 헤더 없음', async () => {
    const res = await api('OPTIONS', '/api/auth/login', { origin: EVIL });
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(res.headers.get('access-control-allow-credentials')).toBeNull();
  });

  it('isAllowedOrigin은 config의 CORS_ORIGINS로 판정한다', () => {
    expect(isAllowedOrigin(ORIGIN)).toBe(true);
    expect(isAllowedOrigin(`${ORIGIN}/`)).toBe(false);
    expect(isAllowedOrigin('http://localhost:5174')).toBe(false);
  });
});

describe('BE-02 cors 미리보기 패턴 (CORS_ORIGIN_PATTERN)', () => {
  const PATTERN = '^https://study-web-[a-z0-9-]+-myteam\\.vercel\\.app$';
  const PREVIEW = 'https://study-web-git-main-myteam.vercel.app';
  const check = createOriginCheck([], PATTERN);

  it('패턴에 맞는 미리보기 주소는 허용', () => {
    expect(check(PREVIEW)).toBe(true);
  });

  it.each([
    [
      '팀 슬러그만 다른 주소',
      'https://study-web-git-main-otherteam.vercel.app',
    ],
    ['http:// 주소', 'http://study-web-git-main-myteam.vercel.app'],
    ['뒤에 도메인을 붙인 주소', `${PREVIEW}.evil.com`],
  ])('%s는 거부', (_, origin) => {
    expect(check(origin)).toBe(false);
  });

  it('패턴 미설정(null)이면 같은 미리보기 주소도 거부', () => {
    expect(createOriginCheck([ORIGIN], null)(PREVIEW)).toBe(false);
  });

  it('정확히 일치하는 출처 목록은 패턴과 함께 허용', () => {
    const both = createOriginCheck([ORIGIN], PATTERN);
    expect(both(ORIGIN)).toBe(true);
    expect(both(PREVIEW)).toBe(true);
    expect(both(EVIL)).toBe(false);
  });
});

describe('BE-02 오류 응답에도 CORS 헤더가 붙는다', () => {
  it('허용 출처 POST /api/nope → 404 NOT_FOUND JSON + ACAO', async () => {
    const res = await api('POST', '/api/nope', { body: {} });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: 'NOT_FOUND', message: '찾을 수 없어요.' },
    });
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  });

  it('허용 출처의 Content-Type 없는 POST → 400 VALIDATION_ERROR + ACAO', async () => {
    const res = await api('POST', '/api/nope', { contentType: null });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: { code: 'VALIDATION_ERROR', message: '입력값을 확인해 주세요.' },
    });
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  });

  it('text/plain POST → 400 VALIDATION_ERROR (JSON만 받는다)', async () => {
    const res = await api('POST', '/api/nope', {
      contentType: 'text/plain',
      body: {},
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('미디어 타입은 대소문자·charset 무관하게 application/json이면 통과 → 404', async () => {
    const res = await api('PATCH', '/api/nope', {
      contentType: 'Application/JSON; charset=utf-8',
      body: {},
    });
    expect(res.status).toBe(404);
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
  });
});
