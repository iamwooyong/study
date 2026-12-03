export type Config = {
  databaseUrl: string;
  anthropicApiKey: string;
  /** 없으면 /api/tts가 503을 주고, 앱은 기기 음성으로 재생한다 */
  googleTtsApiKey: string | null;
  claudeModel: string;
  port: number;
  cookieSecure: boolean;
  cookieSameSite: 'lax' | 'none';
  corsOrigins: string[];
  corsOriginPattern: string | null;
};

const DEFAULT_CLAUDE_MODEL = 'claude-sonnet-5-5';

export function loadConfig(env: Record<string, string | undefined>): Config {
  // 빈 문자열은 값 없음으로 취급
  const get = (name: string): string | undefined => env[name] || undefined;
  const required = (name: string): string => {
    const v = get(name);
    if (v === undefined) throw new Error(`${name} is required`);
    return v;
  };

  const databaseUrl = required('DATABASE_URL');
  const anthropicApiKey = required('ANTHROPIC_API_KEY');

  const corsOriginPattern = get('CORS_ORIGIN_PATTERN') ?? null;
  if (corsOriginPattern !== null) {
    if (env.VERCEL_ENV === 'production') {
      throw new Error('CORS_ORIGIN_PATTERN must not be set in production');
    }
    if (
      !corsOriginPattern.startsWith('^') ||
      !corsOriginPattern.endsWith('$')
    ) {
      throw new Error('CORS_ORIGIN_PATTERN must start with ^ and end with $');
    }
    try {
      new RegExp(corsOriginPattern);
    } catch (e) {
      throw new Error(
        `CORS_ORIGIN_PATTERN is not a valid regex: ${(e as Error).message}`,
      );
    }
  }

  const corsOrigins = (get('CORS_ORIGINS') ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o !== '');
  if (corsOrigins.length === 0 && corsOriginPattern === null) {
    throw new Error('CORS_ORIGINS is required (or CORS_ORIGIN_PATTERN)');
  }
  for (const o of corsOrigins) {
    let origin: string;
    try {
      origin = new URL(o).origin;
    } catch {
      throw new Error(`CORS_ORIGINS has an invalid URL: ${o}`);
    }
    if (origin !== o) {
      throw new Error(`CORS_ORIGINS entry must be a bare origin: ${o}`);
    }
  }

  const portRaw = get('PORT') ?? '3000';
  const port = Number(portRaw);
  if (!/^\d+$/.test(portRaw) || port < 1 || port > 65535) {
    throw new Error(`PORT must be an integer 1-65535: ${portRaw}`);
  }

  const secureRaw = get('COOKIE_SECURE') ?? 'true';
  if (secureRaw !== 'true' && secureRaw !== 'false') {
    throw new Error(`COOKIE_SECURE must be 'true' or 'false': ${secureRaw}`);
  }
  const cookieSecure = secureRaw === 'true';

  const cookieSameSite = get('COOKIE_SAME_SITE') ?? 'lax';
  if (cookieSameSite !== 'lax' && cookieSameSite !== 'none') {
    throw new Error(
      `COOKIE_SAME_SITE must be 'lax' or 'none': ${cookieSameSite}`,
    );
  }
  if (cookieSameSite === 'none' && !cookieSecure) {
    throw new Error('COOKIE_SAME_SITE=none requires COOKIE_SECURE=true');
  }

  return {
    databaseUrl,
    anthropicApiKey,
    googleTtsApiKey: get('GOOGLE_TTS_API_KEY') ?? null,
    claudeModel: get('CLAUDE_MODEL') ?? DEFAULT_CLAUDE_MODEL,
    port,
    cookieSecure,
    cookieSameSite,
    corsOrigins,
    corsOriginPattern,
  };
}

export const config: Config = loadConfig(process.env);
