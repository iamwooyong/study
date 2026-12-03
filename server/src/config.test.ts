import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from './config.ts';

const base = {
  DATABASE_URL: 'postgres://u@localhost:5432/db',
  ANTHROPIC_API_KEY: 'k',
  CORS_ORIGINS: 'http://localhost:5173',
};

describe('loadConfig', () => {
  it('최소 유효 env → 기본값', () => {
    expect(loadConfig(base)).toEqual({
      databaseUrl: base.DATABASE_URL,
      anthropicApiKey: 'k',
      googleTtsApiKey: null,
      claudeModel: 'claude-sonnet-5-5',
      port: 3000,
      cookieSecure: true,
      cookieSameSite: 'lax',
      corsOrigins: ['http://localhost:5173'],
      corsOriginPattern: null,
    });
  });

  it.each(['DATABASE_URL', 'ANTHROPIC_API_KEY', 'CORS_ORIGINS'])(
    'BE-01 필수 변수 누락 오류: %s 없음',
    (name) => {
      const env: Record<string, string | undefined> = { ...base };
      delete env[name];
      expect(() => loadConfig(env)).toThrow(new RegExp(name));
    },
  );

  it.each(['DATABASE_URL', 'ANTHROPIC_API_KEY', 'CORS_ORIGINS'])(
    'BE-01 필수 변수 누락 오류: %s 빈 문자열',
    (name) => {
      expect(() => loadConfig({ ...base, [name]: '' })).toThrow(
        new RegExp(name),
      );
    },
  );

  it('CORS_ORIGINS가 쉼표·공백뿐이면 오류', () => {
    expect(() => loadConfig({ ...base, CORS_ORIGINS: ' , ' })).toThrow(
      /CORS_ORIGINS/,
    );
  });

  it('BE-01 VERCEL_ENV=production + CORS_ORIGIN_PATTERN 오류', () => {
    expect(() =>
      loadConfig({
        ...base,
        VERCEL_ENV: 'production',
        CORS_ORIGIN_PATTERN: '^https://x-.*\\.vercel\\.app$',
      }),
    ).toThrow(/CORS_ORIGIN_PATTERN/);
  });

  it('VERCEL_ENV=production이고 패턴 없으면 통과', () => {
    expect(
      loadConfig({ ...base, VERCEL_ENV: 'production' }).corsOriginPattern,
    ).toBeNull();
  });

  it('VERCEL_ENV=preview + 패턴만 있으면 CORS_ORIGINS 없이 통과', () => {
    const c = loadConfig({
      ...base,
      CORS_ORIGINS: '',
      VERCEL_ENV: 'preview',
      CORS_ORIGIN_PATTERN: '^https://a\\.com$',
    });
    expect(c.corsOrigins).toEqual([]);
    expect(c.corsOriginPattern).toBe('^https://a\\.com$');
  });

  it('CORS_ORIGINS 쉼표 split·trim', () => {
    expect(
      loadConfig({ ...base, CORS_ORIGINS: 'http://a.com, http://b.com' })
        .corsOrigins,
    ).toEqual(['http://a.com', 'http://b.com']);
  });

  it.each(['*', 'http://localhost:5173/', 'https://a.com/x', 'not a url'])(
    'CORS_ORIGINS 잘못된 origin 오류: %s',
    (o) => {
      expect(() => loadConfig({ ...base, CORS_ORIGINS: o })).toThrow(
        /CORS_ORIGINS/,
      );
    },
  );

  it.each(['https://a\\.com', '^https://a\\.com', 'https://a\\.com$', '^($'])(
    'CORS_ORIGIN_PATTERN 형식 오류: %s',
    (p) => {
      expect(() => loadConfig({ ...base, CORS_ORIGIN_PATTERN: p })).toThrow(
        /CORS_ORIGIN_PATTERN/,
      );
    },
  );

  it('BE-01 CLAUDE_MODEL로만 모델 읽기(기본 claude-sonnet-5-5)', () => {
    expect(loadConfig(base).claudeModel).toBe('claude-sonnet-5-5');
    expect(loadConfig({ ...base, CLAUDE_MODEL: '' }).claudeModel).toBe(
      'claude-sonnet-5-5',
    );
    expect(loadConfig({ ...base, ANTHROPIC_MODEL: 'other' }).claudeModel).toBe(
      'claude-sonnet-5-5',
    );
    expect(loadConfig({ ...base, CLAUDE_MODEL: 'claude-x' }).claudeModel).toBe(
      'claude-x',
    );
  });

  it('PORT 지정', () => {
    expect(loadConfig({ ...base, PORT: '8080' }).port).toBe(8080);
  });

  it.each(['abc', '0', '65536', '1.5', '-1'])('PORT 오류: %s', (p) => {
    expect(() => loadConfig({ ...base, PORT: p })).toThrow(/PORT/);
  });

  it('COOKIE_SECURE', () => {
    expect(loadConfig({ ...base, COOKIE_SECURE: 'false' }).cookieSecure).toBe(
      false,
    );
    expect(loadConfig({ ...base, COOKIE_SECURE: 'true' }).cookieSecure).toBe(
      true,
    );
    expect(() => loadConfig({ ...base, COOKIE_SECURE: 'yes' })).toThrow(
      /COOKIE_SECURE/,
    );
  });

  it('COOKIE_SAME_SITE', () => {
    expect(
      loadConfig({ ...base, COOKIE_SAME_SITE: 'none' }).cookieSameSite,
    ).toBe('none');
    expect(() =>
      loadConfig({ ...base, COOKIE_SAME_SITE: 'none', COOKIE_SECURE: 'false' }),
    ).toThrow(/COOKIE_SAME_SITE/);
    expect(() => loadConfig({ ...base, COOKIE_SAME_SITE: 'strict' })).toThrow(
      /COOKIE_SAME_SITE/,
    );
  });
});

describe('config 모듈 로드', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('process.env로 config를 만든다', async () => {
    vi.resetModules();
    const { config } = await import('./config.ts');
    expect(config.databaseUrl).toBe(process.env.DATABASE_URL);
    expect(config.cookieSecure).toBe(false);
  });

  it('BE-01 필수 변수 누락 오류: 모듈 로드 시 DATABASE_URL 검증', async () => {
    vi.stubEnv('DATABASE_URL', '');
    vi.resetModules();
    await expect(import('./config.ts')).rejects.toThrow(/DATABASE_URL/);
  });
});
