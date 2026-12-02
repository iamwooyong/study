import { describe, expect, it, vi } from 'vitest';
import { pool } from '../src/db.ts';
import { updateNickname } from '../src/features/me/service.ts';
import {
  api,
  createLoggedIn,
  createMember,
  createSession,
  useTestApp,
} from './helpers.ts';

useTestApp();

const err = (code: string, message: string) => ({ error: { code, message } });
const VALIDATION = err('VALIDATION_ERROR', '입력값을 확인해 주세요.');

const nicknameOf = async (id: string) =>
  (
    await pool.query<{ nickname: string }>(
      'SELECT nickname FROM member WHERE id = $1',
      [id],
    )
  ).rows[0]?.nickname;
const patchNickname = (cookie: string | undefined, body: unknown) =>
  api('PATCH', '/api/me/nickname', { cookie, body });
const mj = () => createLoggedIn({ loginId: 'mj2012', nickname: '민준' });

describe('BE-14 PATCH /api/me/nickname (FR-05, SC-05)', () => {
  it('AC-05-3 / BR-16: " 민준킹 "은 "민준킹"으로 저장되고 Member를 돌려준다', async () => {
    const me = await mj();
    const res = await patchNickname(me.cookie, { nickname: ' 민준킹 ' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: me.id,
      loginId: 'mj2012',
      nickname: '민준킹',
      role: 'LEARNER',
      status: 'APPROVED',
    });
    expect(await nicknameOf(me.id)).toBe('민준킹');
    // 이후 /api/me에도 반영된다
    const after = await api('GET', '/api/me', { cookie: me.cookie });
    expect(after.body.nickname).toBe('민준킹');
  });

  it('BR-16: 12자는 허용 (경계)', async () => {
    const me = await mj();
    const nickname = '가'.repeat(12);
    const res = await patchNickname(me.cookie, { nickname });
    expect(res.status).toBe(200);
    expect(await nicknameOf(me.id)).toBe(nickname);
  });

  it('PA-10: 다른 회원과 같은 닉네임도 허용', async () => {
    await createMember({ nickname: '하윤' });
    const me = await mj();
    const res = await patchNickname(me.cookie, { nickname: '하윤' });
    expect(res.status).toBe(200);
    expect(await nicknameOf(me.id)).toBe('하윤');
  });

  it.each([
    ['"  " (AC-05-2, BR-16)', { nickname: '  ' }],
    ['13자 (AC-05-2, BR-16)', { nickname: '가'.repeat(13) }],
    ['빈 문자열', { nickname: '' }],
    ['닉네임이 숫자', { nickname: 123 }],
    ['닉네임 null', { nickname: null }],
    ['닉네임 없음', {}],
  ])('AC-05-2 거부: %s → 400, 기존 닉네임 유지', async (_label, body) => {
    const me = await mj();
    const res = await patchNickname(me.cookie, body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual(VALIDATION);
    expect(await nicknameOf(me.id)).toBe('민준');
  });

  it('본문 없는 요청 → 400, 기존 닉네임 유지', async () => {
    const me = await mj();
    const res = await patchNickname(me.cookie, undefined);
    expect(res.status).toBe(400);
    expect(res.body).toEqual(VALIDATION);
    expect(await nicknameOf(me.id)).toBe('민준');
  });

  it('AC-05-1 / BR-04 / SC-18 #3: 본문의 id·memberId·loginId·role은 무시하고 본인 닉네임만 바꾼다', async () => {
    const other = await createMember({ loginId: 'kid01', nickname: '하윤' });
    const me = await mj();
    const res = await patchNickname(me.cookie, {
      nickname: '민준킹',
      id: other.id,
      memberId: other.id,
      loginId: 'kid01',
      role: 'ADMIN',
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: me.id,
      loginId: 'mj2012',
      nickname: '민준킹',
      role: 'LEARNER',
    });
    expect(await nicknameOf(me.id)).toBe('민준킹');
    expect(await nicknameOf(other.id)).toBe('하윤');
    const { rows } = await pool.query(
      "SELECT count(*)::int AS n FROM member WHERE role = 'ADMIN'",
    );
    expect(rows[0].n).toBe(0);
  });

  it('로그인하지 않으면 401, 어떤 닉네임도 바뀌지 않는다', async () => {
    const other = await createMember({ nickname: '하윤' });
    const res = await patchNickname(undefined, {
      nickname: '민준킹',
      id: other.id,
    });
    expect(res.status).toBe(401);
    expect(res.body).toEqual(err('UNAUTHENTICATED', '로그인이 필요해요.'));
    expect(await nicknameOf(other.id)).toBe('하윤');
  });

  it('CSRF: 허용되지 않은 Origin이면 403, 기존 닉네임 유지', async () => {
    const me = await mj();
    const res = await api('PATCH', '/api/me/nickname', {
      cookie: me.cookie,
      body: { nickname: '민준킹' },
      origin: 'https://evil.example',
    });
    expect(res.status).toBe(403);
    expect(res.body).toEqual(
      err('ORIGIN_NOT_ALLOWED', '허용되지 않은 출처예요.'),
    );
    expect(await nicknameOf(me.id)).toBe('민준');
  });

  it('updateNickname: 없는 회원 id면 throw하고 아무 행도 바꾸지 않는다', async () => {
    const other = await createMember({ nickname: '하윤' });
    await expect(updateNickname('999999', '민준킹')).rejects.toThrow();
    expect(await nicknameOf(other.id)).toBe('하윤');
  });
});

describe('BE-13 GET /api/me/stamps (FR-13, SC-13)', () => {
  const getStamps = (cookie?: string) =>
    api('GET', '/api/me/stamps', { cookie });
  /** 도장마다 근거 세션이 필요하므로 COMPLETED 세션을 하나씩 만들어 붙인다 */
  const addStamp = async (memberId: string, studyDate: string) => {
    const sid = await createSession(memberId, { status: 'COMPLETED' });
    await pool.query(
      'INSERT INTO stamp (member_id, study_date, session_id) VALUES ($1, $2, $3)',
      [memberId, studyDate, sid],
    );
  };
  // KST 정오 근처 (UTC 03:00 = KST 12:00)
  const at = (date: string) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(`${date}T03:00:00.000Z`);
  };

  it('AC-13-3 / SC-13: 12/1·12/2 도장 → 12/2 (true,2), 12/3 (false,2), 12/3 도장 후 (true,3), 다른 회원 12/4 (false,0)', async () => {
    const me = await mj();
    await addStamp(me.id, '2026-12-01');
    await addStamp(me.id, '2026-12-02');

    at('2026-12-02');
    let res = await getStamps(me.cookie);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ hasStampToday: true, streak: 2 });

    // 오늘 도장이 없어도 어제까지 이어졌으면 streak은 유지된다
    at('2026-12-03');
    res = await getStamps(me.cookie);
    expect(res.body).toEqual({ hasStampToday: false, streak: 2 });

    await addStamp(me.id, '2026-12-03');
    res = await getStamps(me.cookie);
    expect(res.body).toEqual({ hasStampToday: true, streak: 3 });

    // 12/1·12/2만 있는 회원은 12/4에 연속이 끊긴다
    const other = await createLoggedIn({ loginId: 'kid01' });
    await addStamp(other.id, '2026-12-01');
    await addStamp(other.id, '2026-12-02');
    at('2026-12-04');
    res = await getStamps(other.cookie);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ hasStampToday: false, streak: 0 });
  });

  it('도장이 없으면 (false, 0)', async () => {
    const me = await mj();
    const res = await getStamps(me.cookie);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ hasStampToday: false, streak: 0 });
  });

  it('AC-13-2: streak은 저장하지 않는다 (information_schema에 streak 컬럼·테이블이 없다)', async () => {
    const columns = await pool.query(
      "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public' AND column_name ILIKE '%streak%'",
    );
    expect(columns.rows).toEqual([]);
    const tables = await pool.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name ILIKE '%streak%'",
    );
    expect(tables.rows).toEqual([]);
  });

  it('SC-18 #9: 로그인하지 않으면 401', async () => {
    const res = await getStamps();
    expect(res.status).toBe(401);
    expect(res.body).toEqual(err('UNAUTHENTICATED', '로그인이 필요해요.'));
  });

  it('4장 결정 5: ADMIN도 로그인만 하면 200', async () => {
    const admin = await createLoggedIn({ loginId: 'admin', role: 'ADMIN' });
    const res = await getStamps(admin.cookie);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ hasStampToday: false, streak: 0 });
  });
});
