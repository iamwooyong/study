import {
  LOGIN_ID_PATTERN,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../src/domain/rules.ts';

export const PRESET_THEMES = ['여행', '축구', '음식', '학교'] as const;
const ADMIN_NICKNAME = '관리자';

/** 관리자(FR-14)와 PRESET 테마(PA-07)를 한 트랜잭션으로 넣는다. 멱등. 비밀번호는 오류·로그에 넣지 않는다. */
export async function seed(
  env: Record<string, string | undefined>,
  now: Date = new Date(),
): Promise<{ adminCreated: boolean; themesCreated: string[] }> {
  const loginId = env.ADMIN_LOGIN_ID || undefined;
  const password = env.ADMIN_PASSWORD || undefined;
  if (loginId === undefined || password === undefined) {
    throw new Error('ADMIN_LOGIN_ID and ADMIN_PASSWORD are required');
  }
  if (!LOGIN_ID_PATTERN.test(loginId)) {
    throw new Error(`ADMIN_LOGIN_ID must match ${LOGIN_ID_PATTERN}`);
  }
  if (
    [...password].length < PASSWORD_MIN_LENGTH ||
    [...password].length > PASSWORD_MAX_LENGTH
  ) {
    throw new Error(
      `ADMIN_PASSWORD length must be ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH}`,
    );
  }
  // 동적 import: db.ts의 pool은 import 시점에 만들어지므로, CLI가 DATABASE_URL을 UNPOOLED로 바꾼 뒤 불러온다 (원칙 5.8)
  const { withTransaction } = await import('../src/db.ts');
  const { hashPassword } = await import('../src/features/auth/service.ts');
  const passwordHash = await hashPassword(password);
  return withTransaction(async (client) => {
    const admin = await client.query(
      `INSERT INTO member (login_id, password_hash, nickname, role, status, consent_agreed_at, signed_up_at)
       VALUES ($1, $2, $3, 'ADMIN', 'APPROVED', $4, $4)
       ON CONFLICT (login_id) DO NOTHING`,
      [loginId, passwordHash, ADMIN_NICKNAME, now],
    );
    const themesCreated: string[] = [];
    for (const name of PRESET_THEMES) {
      const r = await client.query(
        `INSERT INTO theme (name, type, created_at)
         SELECT $1, 'PRESET', $2
         WHERE NOT EXISTS (SELECT 1 FROM theme WHERE name = $1 AND type = 'PRESET')`,
        [name, now],
      );
      if (r.rowCount === 1) themesCreated.push(name);
    }
    return { adminCreated: admin.rowCount === 1, themesCreated };
  });
}

/* v8 ignore start */
if (import.meta.main) {
  if (process.env.DATABASE_URL_UNPOOLED) {
    process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED;
  }
  try {
    const r = await seed(process.env);
    console.log(
      `admin: ${r.adminCreated ? 'created' : 'already exists'}, themes created: ${r.themesCreated.join(', ') || 'none'}`,
    );
    const { pool } = await import('../src/db.ts');
    await pool.end();
  } catch (e) {
    console.error(`seed failed: ${(e as Error).message}`);
    process.exit(1);
  }
}
/* v8 ignore stop */
