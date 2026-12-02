import { describe, expect, it } from 'vitest';
import { pool } from '../src/db.ts';
import { updateNickname } from '../src/features/me/service.ts';
import { api, createLoggedIn, createMember, useTestApp } from './helpers.ts';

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
