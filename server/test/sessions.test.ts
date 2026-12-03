import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  generateCorrections,
  generatePartnerReply,
} from '../src/claude/client.ts';
import { pool } from '../src/db.ts';
import { DIFFICULTY_LEVELS } from '../src/domain/enums.ts';
import { loadLearningSession } from '../src/features/sessions/service.ts';
import {
  addUtterances,
  api,
  captureLogs,
  createLoggedIn,
  createSession,
  createTheme,
  useTestApp,
} from './helpers.ts';

vi.mock('../src/claude/client.ts', () => ({
  generatePartnerReply: vi.fn(),
  generateCorrections: vi.fn(),
}));

useTestApp();

const NOW = '2026-12-03T01:00:00.000Z';

beforeEach(() => {
  vi.mocked(generatePartnerReply)
    .mockReset()
    .mockResolvedValue('Nice! Tell me more.');
  vi.mocked(generateCorrections).mockReset().mockResolvedValue([]);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

const err = (code: string, message: string) => ({ error: { code, message } });
const VALIDATION = err('VALIDATION_ERROR', '입력값을 확인해 주세요.');
const FORBIDDEN = err('FORBIDDEN', '권한이 없어요.');
const UNAUTH = err('UNAUTHENTICATED', '로그인이 필요해요.');
const NOT_FOUND = err('NOT_FOUND', '찾을 수 없어요.');
const ALREADY = err('SESSION_ALREADY_IN_PROGRESS', '진행 중인 학습이 있어요.');
const NOT_IN_PROGRESS = err('SESSION_NOT_IN_PROGRESS', '이미 끝난 학습이에요.');

const learner = () => createLoggedIn({ loginId: 'mj2012', nickname: '민준' });
const admin = () => createLoggedIn({ loginId: 'admin', role: 'ADMIN' });
const start = (cookie: string | undefined, body: unknown) =>
  api('POST', '/api/sessions', { cookie, body });
const current = (cookie?: string) =>
  api('GET', '/api/sessions/current', { cookie });
const speak = (cookie: string | undefined, sessionId: string, body: unknown) =>
  api('POST', `/api/sessions/${sessionId}/utterances`, { cookie, body });

const count = async (sql: string, params: unknown[] = []) =>
  (await pool.query<{ n: number }>(`SELECT count(*)::int AS n ${sql}`, params))
    .rows[0]?.n;
/** 거부 케이스에서 DB가 그대로인지 보기 위한 스냅샷 */
const snapshot = async () => ({
  sessions: (await pool.query('SELECT * FROM learning_session ORDER BY id'))
    .rows,
  themes: (await pool.query('SELECT id, name, type FROM theme ORDER BY id'))
    .rows,
  utterances: (await pool.query('SELECT * FROM utterance ORDER BY id')).rows,
  members: (await pool.query('SELECT * FROM member ORDER BY id')).rows,
});
const inProgressCount = (memberId: string) =>
  count(
    "FROM learning_session WHERE member_id = $1 AND status = 'IN_PROGRESS'",
    [memberId],
  );
const utteranceCount = (sessionId: string) =>
  count('FROM utterance WHERE session_id = $1', [sessionId]);

describe('BE-07 POST /api/sessions (FR-06, FR-07, FR-08)', () => {
  it('AC-08-4 / AC-06-3 / PA-06: PRESET 테마로 시작하면 201, IN_PROGRESS로 언어·난이도가 저장되고 회원 행은 그대로다', async () => {
    const me = await learner();
    const travel = await createTheme('여행');
    const memberBefore = (await snapshot()).members;

    const res = await start(me.cookie, {
      targetLanguage: 'JA',
      difficultyLevel: 'MIDDLE_SCHOOL',
      themeId: travel,
    });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      targetLanguage: 'JA',
      difficultyLevel: 'MIDDLE_SCHOOL',
      theme: { id: travel, name: '여행', type: 'PRESET' },
      status: 'IN_PROGRESS',
      startedAt: NOW,
      endedAt: null,
    });

    const { rows } = await pool.query(
      'SELECT member_id, target_language, difficulty_level, theme_id, status, started_at, ended_at FROM learning_session WHERE id = $1',
      [res.body.id],
    );
    expect(rows).toEqual([
      {
        member_id: me.id,
        target_language: 'JA',
        difficulty_level: 'MIDDLE_SCHOOL',
        theme_id: travel,
        status: 'IN_PROGRESS',
        started_at: new Date(NOW),
        ended_at: null,
      },
    ]);
    // PA-06: 언어·난이도는 회원이 아니라 세션에 저장된다
    expect((await snapshot()).members).toEqual(memberBefore);
  });

  it.each(DIFFICULTY_LEVELS)(
    'BR-18 / AC-06-2: 난이도 %s는 허용된다',
    async (level) => {
      const me = await learner();
      const travel = await createTheme('여행');
      const res = await start(me.cookie, {
        targetLanguage: 'EN',
        difficultyLevel: level,
        themeId: travel,
      });
      expect(res.status).toBe(201);
      expect(res.body.difficultyLevel).toBe(level);
    },
  );

  describe('SC-06 대체 입력: 400 VALIDATION_ERROR, DB 상태 불변', () => {
    const cases: [string, (preset: string, custom: string) => unknown][] = [
      [
        'AC-08-1 / BR-05: 테마 누락',
        () => ({ targetLanguage: 'EN', difficultyLevel: 'KINDERGARTEN' }),
      ],
      [
        'BR-05: 언어 누락',
        (p) => ({ difficultyLevel: 'KINDERGARTEN', themeId: p }),
      ],
      ['BR-05: 난이도 누락', (p) => ({ targetLanguage: 'EN', themeId: p })],
      [
        'AC-06-1 / BR-06: 언어 ZH',
        (p) => ({
          targetLanguage: 'ZH',
          difficultyLevel: 'KINDERGARTEN',
          themeId: p,
        }),
      ],
      [
        'BR-06: 언어 소문자 en',
        (p) => ({
          targetLanguage: 'en',
          difficultyLevel: 'KINDERGARTEN',
          themeId: p,
        }),
      ],
      [
        'AC-06-2 / BR-18: 난이도 UNIVERSITY',
        (p) => ({
          targetLanguage: 'EN',
          difficultyLevel: 'UNIVERSITY',
          themeId: p,
        }),
      ],
      [
        'BR-05: themeId와 customThemeName을 둘 다 줌',
        (p) => ({
          targetLanguage: 'EN',
          difficultyLevel: 'KINDERGARTEN',
          themeId: p,
          customThemeName: '축구',
        }),
      ],
      [
        'BR-07: CUSTOM 테마 id를 themeId로 줌',
        (_p, c) => ({
          targetLanguage: 'EN',
          difficultyLevel: 'KINDERGARTEN',
          themeId: c,
        }),
      ],
      [
        'BR-07: 없는 themeId',
        () => ({
          targetLanguage: 'EN',
          difficultyLevel: 'KINDERGARTEN',
          themeId: '999999',
        }),
      ],
      [
        'themeId가 숫자 타입',
        (p) => ({
          targetLanguage: 'EN',
          difficultyLevel: 'KINDERGARTEN',
          themeId: Number(p),
        }),
      ],
      [
        'themeId 형식 오류 abc',
        () => ({
          targetLanguage: 'EN',
          difficultyLevel: 'KINDERGARTEN',
          themeId: 'abc',
        }),
      ],
      [
        'customThemeName이 문자열이 아님',
        () => ({
          targetLanguage: 'EN',
          difficultyLevel: 'KINDERGARTEN',
          customThemeName: 123,
        }),
      ],
      ['본문이 배열', () => []],
      ['본문 없음', () => undefined],
    ];
    it.each(cases)('%s', async (_label, makeBody) => {
      const me = await learner();
      const preset = await createTheme('여행');
      const custom = await createTheme('우리집 강아지', 'CUSTOM');
      const before = await snapshot();

      const res = await start(me.cookie, makeBody(preset, custom));
      expect(res.status).toBe(400);
      expect(res.body).toEqual(VALIDATION);
      expect(await snapshot()).toEqual(before);
    });
  });

  it('AC-07-2 / BR-17: " 축구 "는 CUSTOM 테마 "축구"로 저장된다', async () => {
    const me = await learner();
    const res = await start(me.cookie, {
      targetLanguage: 'JA',
      difficultyLevel: 'MIDDLE_SCHOOL',
      customThemeName: ' 축구 ',
    });
    expect(res.status).toBe(201);
    expect(res.body.theme).toEqual({
      id: expect.any(String),
      name: '축구',
      type: 'CUSTOM',
    });
    const { rows } = await pool.query(
      'SELECT t.id, t.name, t.type FROM learning_session s JOIN theme t ON t.id = s.theme_id WHERE s.id = $1',
      [res.body.id],
    );
    expect(rows).toEqual([
      { id: res.body.theme.id, name: '축구', type: 'CUSTOM' },
    ]);
  });

  it.each([
    ['20자', '가'.repeat(20)],
    ['앞뒤 공백 + 20자', `  ${'가'.repeat(20)}  `],
    ['이모지 20개 (코드 포인트 기준)', '😀'.repeat(20)],
  ])('AC-07-3 / BR-17 / SC-07: %s는 201', async (_label, name) => {
    const me = await learner();
    const res = await start(me.cookie, {
      targetLanguage: 'EN',
      difficultyLevel: 'ADULT_BEGINNER',
      customThemeName: name,
    });
    expect(res.status).toBe(201);
    expect(res.body.theme.name).toBe(name.trim());
  });

  it.each([
    ['빈 문자열', ''],
    ['공백만', '   '],
    ['21자', '가'.repeat(21)],
  ])(
    'AC-07-3 / BR-17 / SC-07: %s는 400이고 테마·세션이 생기지 않는다',
    async (_label, name) => {
      const me = await learner();
      const before = await snapshot();
      const res = await start(me.cookie, {
        targetLanguage: 'EN',
        difficultyLevel: 'ADULT_BEGINNER',
        customThemeName: name,
      });
      expect(res.status).toBe(400);
      expect(res.body).toEqual(VALIDATION);
      expect(await snapshot()).toEqual(before);
    },
  );

  it('AC-08-2 / BR-14 / A-10: ADMIN이 시작하면 403이고 세션이 생기지 않는다', async () => {
    const a = await admin();
    const travel = await createTheme('여행');
    const before = await snapshot();
    const res = await start(a.cookie, {
      targetLanguage: 'EN',
      difficultyLevel: 'KINDERGARTEN',
      themeId: travel,
    });
    expect(res.status).toBe(403);
    expect(res.body).toEqual(FORBIDDEN);
    expect(await snapshot()).toEqual(before);
  });

  it('로그인하지 않으면 401', async () => {
    const travel = await createTheme('여행');
    const res = await start(undefined, {
      targetLanguage: 'EN',
      difficultyLevel: 'KINDERGARTEN',
      themeId: travel,
    });
    expect(res.status).toBe(401);
    expect(res.body).toEqual(UNAUTH);
    expect(await count('FROM learning_session')).toBe(0);
  });

  it('BR-14 / AC-08-3 / SC-14: IN_PROGRESS 세션이 있으면 새 시작은 409이고 직접 입력 테마도 남지 않는다', async () => {
    const me = await learner();
    const existing = await createSession(me.id, {
      targetLanguage: 'JA',
      difficultyLevel: 'MIDDLE_SCHOOL',
    });
    const before = await snapshot();

    const res = await start(me.cookie, {
      targetLanguage: 'EN',
      difficultyLevel: 'KINDERGARTEN',
      customThemeName: '우주',
    });
    expect(res.status).toBe(409);
    expect(res.body).toEqual(ALREADY);
    // 트랜잭션 롤백으로 CUSTOM 테마 INSERT도 취소된다
    expect(await snapshot()).toEqual(before);
    // SC-14 사후 조건: 기존 세션이 그대로 진행 중이다
    const cur = await current(me.cookie);
    expect(cur.body.learningSession.id).toBe(existing);
    expect(cur.body.learningSession.targetLanguage).toBe('JA');
  });

  it('BR-14: COMPLETED 세션만 있거나 다른 회원이 진행 중이면 새로 시작할 수 있다', async () => {
    const me = await learner();
    const other = await createLoggedIn({ loginId: 'kid01' });
    await createSession(me.id, { status: 'COMPLETED' });
    await createSession(other.id);
    const travel = await createTheme('여행');

    const res = await start(me.cookie, {
      targetLanguage: 'EN',
      difficultyLevel: 'KINDERGARTEN',
      themeId: travel,
    });
    expect(res.status).toBe(201);
    expect(await inProgressCount(me.id)).toBe(1);
  });

  it('원칙 4.4 동시성 / NFR-04: 같은 회원이 POST 2건을 동시에 보내면 [201, 409]이고 IN_PROGRESS는 1행이다', async () => {
    const me = await learner();
    const body = {
      targetLanguage: 'EN',
      difficultyLevel: 'KINDERGARTEN',
      customThemeName: '축구',
    };
    const results = await Promise.all([
      start(me.cookie, body),
      start(me.cookie, body),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(results.find((r) => r.status === 409)?.body).toEqual(ALREADY);
    expect(await inProgressCount(me.id)).toBe(1);
    // 실패한 쪽의 CUSTOM 테마는 롤백된다
    expect(await count("FROM theme WHERE type = 'CUSTOM'")).toBe(1);
  });

  it('제약 직접 확인: SQL로 두 번째 IN_PROGRESS를 INSERT하면 23505 learning_session_one_in_progress_per_member', async () => {
    const me = await learner();
    const travel = await createTheme('여행');
    await createSession(me.id, { themeId: travel });
    await expect(
      pool.query(
        `INSERT INTO learning_session (member_id, target_language, difficulty_level, theme_id, status, started_at)
         VALUES ($1, 'EN', 'KINDERGARTEN', $2, 'IN_PROGRESS', now())`,
        [me.id, travel],
      ),
    ).rejects.toMatchObject({
      code: '23505',
      constraint: 'learning_session_one_in_progress_per_member',
    });
    expect(await inProgressCount(me.id)).toBe(1);
  });
});

describe('BE-07 GET /api/sessions/current (FR-08, SC-14)', () => {
  it('loadLearningSession: 없는 세션 id면 null', async () => {
    expect(await loadLearningSession('999999')).toBeNull();
  });

  it('SC-14 2단계: 진행 중 세션과 기존 발화 3개, 발화 수 3을 준다', async () => {
    const me = await learner();
    const soccer = await createTheme('축구', 'CUSTOM');
    const sid = await createSession(me.id, {
      themeId: soccer,
      targetLanguage: 'JA',
      difficultyLevel: 'MIDDLE_SCHOOL',
      startedAt: new Date('2026-12-03T00:50:00.000Z'),
    });
    const ids = await addUtterances(
      sid,
      3,
      'LEARNER',
      new Date('2026-12-03T00:55:00.000Z'),
    );

    const res = await current(me.cookie);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      learningSession: {
        id: sid,
        targetLanguage: 'JA',
        difficultyLevel: 'MIDDLE_SCHOOL',
        theme: { id: soccer, name: '축구', type: 'CUSTOM' },
        status: 'IN_PROGRESS',
        startedAt: '2026-12-03T00:50:00.000Z',
        endedAt: null,
        utterances: ids.map((id, i) => ({
          id,
          speaker: 'LEARNER',
          text: `utterance ${i + 1}`,
          spokenAt: '2026-12-03T00:55:00.000Z',
        })),
        learnerUtteranceCount: 3,
      },
    });
  });

  it('AC-09-4: 발화는 spokenAt, id 순이고 learnerUtteranceCount는 LEARNER만 센다', async () => {
    const me = await learner();
    const sid = await createSession(me.id);
    // id 순과 시각 순을 일부러 엇갈리게 넣는다
    const [late] = await addUtterances(
      sid,
      1,
      'LEARNER',
      new Date('2026-12-03T00:59:00.000Z'),
    );
    const [partner] = await addUtterances(
      sid,
      1,
      'PARTNER',
      new Date('2026-12-03T00:58:00.000Z'),
    );
    const [early] = await addUtterances(
      sid,
      1,
      'LEARNER',
      new Date('2026-12-03T00:58:00.000Z'),
    );

    const res = await current(me.cookie);
    expect(res.status).toBe(200);
    expect(
      res.body.learningSession.utterances.map((u: { id: string }) => u.id),
    ).toEqual([partner, early, late]);
    expect(res.body.learningSession.learnerUtteranceCount).toBe(2);
  });

  it('진행 중 세션이 없으면 {learningSession: null} (COMPLETED·타인 세션은 무시)', async () => {
    const me = await learner();
    const other = await createLoggedIn({ loginId: 'kid01' });
    expect((await current(me.cookie)).body).toEqual({ learningSession: null });

    await createSession(me.id, { status: 'COMPLETED' });
    await createSession(other.id);
    const res = await current(me.cookie);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ learningSession: null });
  });

  it('ADMIN이면 403, 로그인하지 않으면 401', async () => {
    const a = await admin();
    const forbidden = await current(a.cookie);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body).toEqual(FORBIDDEN);

    const unauth = await current();
    expect(unauth.status).toBe(401);
    expect(unauth.body).toEqual(UNAUTH);
  });
});

describe('BE-08 POST /api/sessions/:id/utterances (FR-09)', () => {
  it('AC-09-1: 정상 텍스트는 trim해서 LEARNER 발화로 저장되고 201', async () => {
    const me = await learner();
    const sid = await createSession(me.id);
    await addUtterances(sid, 2, 'LEARNER');
    await addUtterances(sid, 1, 'PARTNER');

    const res = await speak(me.cookie, sid, { text: '  Hello there  ' });
    expect(res.status).toBe(201);
    expect(res.body.learnerUtterance).toEqual({
      id: expect.any(String),
      speaker: 'LEARNER',
      text: 'Hello there',
      spokenAt: NOW,
    });
    expect(res.body.learnerUtteranceCount).toBe(3);

    const { rows } = await pool.query(
      'SELECT session_id, speaker, text, spoken_at FROM utterance WHERE id = $1',
      [res.body.learnerUtterance.id],
    );
    expect(rows).toEqual([
      {
        session_id: sid,
        speaker: 'LEARNER',
        text: 'Hello there',
        spoken_at: new Date(NOW),
      },
    ]);
  });

  it.each([
    ['500자', 'a'.repeat(500)],
    ['이모지 500개 (코드 포인트 기준)', '😀'.repeat(500)],
  ])('AC-09-1: %s는 성공한다 (경계)', async (_label, text) => {
    const me = await learner();
    const sid = await createSession(me.id);
    const res = await speak(me.cookie, sid, { text });
    expect(res.status).toBe(201);
    expect(res.body.learnerUtterance.text).toBe(text);
    // LEARNER 1개 + PARTNER 응답 1개 (BE-10)
    expect(await utteranceCount(sid)).toBe(2);
  });

  it.each([
    ['0자', { text: '' }],
    ['공백만', { text: '   ' }],
    ['501자', { text: 'a'.repeat(501) }],
    ['text 누락', {}],
    ['text가 문자열이 아님', { text: 123 }],
    ['본문 없음', undefined],
  ])('AC-09-1: %s는 400이고 발화가 추가되지 않는다', async (_label, body) => {
    const me = await learner();
    const sid = await createSession(me.id);
    await addUtterances(sid, 1);
    const before = await snapshot();
    const res = await speak(me.cookie, sid, body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual(VALIDATION);
    expect(await snapshot()).toEqual(before);
  });

  it('AC-09-3 / BR-13 / SC-18 #6: 본인의 COMPLETED 세션이면 409이고 발화 수가 그대로다', async () => {
    const me = await learner();
    const sid = await createSession(me.id);
    await addUtterances(sid, 2);
    await pool.query(
      "UPDATE learning_session SET status = 'COMPLETED', ended_at = $2 WHERE id = $1",
      [sid, new Date(NOW)],
    );
    const before = await snapshot();

    const res = await speak(me.cookie, sid, { text: 'one more' });
    expect(res.status).toBe(409);
    expect(res.body).toEqual(NOT_IN_PROGRESS);
    expect(await utteranceCount(sid)).toBe(2);
    expect(await snapshot()).toEqual(before);
  });

  it('SC-18 #5 / DQ-04: 타인 세션에 보내면 404이고 발화가 추가되지 않는다', async () => {
    const me = await learner();
    const other = await createLoggedIn({ loginId: 'kid01' });
    const sid = await createSession(other.id);
    const before = await snapshot();

    const res = await speak(me.cookie, sid, { text: 'hello' });
    expect(res.status).toBe(404);
    expect(res.body).toEqual(NOT_FOUND);
    expect(await snapshot()).toEqual(before);
  });

  it('SC-18 #5: 타인의 COMPLETED 세션도 409가 아니라 404 (존재 여부를 숨긴다)', async () => {
    const me = await learner();
    const other = await createLoggedIn({ loginId: 'kid01' });
    const sid = await createSession(other.id, { status: 'COMPLETED' });
    const res = await speak(me.cookie, sid, { text: 'hello' });
    expect(res.status).toBe(404);
    expect(res.body).toEqual(NOT_FOUND);
  });

  it.each([
    ['없는 id', '999999'],
    ['형식 오류 abc', 'abc'],
    ['19자리 숫자', '1234567890123456789'],
  ])('DQ-04: %s는 404', async (_label, id) => {
    const me = await learner();
    const res = await speak(me.cookie, id, { text: 'hello' });
    expect(res.status).toBe(404);
    expect(res.body).toEqual(NOT_FOUND);
    expect(await count('FROM utterance')).toBe(0);
  });

  it('ADMIN이면 403, 로그인하지 않으면 401이고 발화가 추가되지 않는다', async () => {
    const me = await learner();
    const a = await admin();
    const sid = await createSession(me.id);

    const forbidden = await speak(a.cookie, sid, { text: 'hello' });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body).toEqual(FORBIDDEN);

    const unauth = await speak(undefined, sid, { text: 'hello' });
    expect(unauth.status).toBe(401);
    expect(unauth.body).toEqual(UNAUTH);

    expect(await utteranceCount(sid)).toBe(0);
  });
});

describe('BE-10 발화 API의 대화 상대 응답 (FR-09, 원칙 2.3)', () => {
  const PARTNER_FAILED = err(
    'PARTNER_REPLY_FAILED',
    '응답을 받지 못했어요. 다시 말해 주세요.',
  );
  const rowsOf = async (sessionId: string) =>
    (
      await pool.query<{ speaker: string; text: string }>(
        'SELECT speaker, text FROM utterance WHERE session_id = $1 ORDER BY spoken_at, id',
        [sessionId],
      )
    ).rows;
  const statusOf = async (sessionId: string) =>
    (
      await pool.query<{ status: string }>(
        'SELECT status FROM learning_session WHERE id = $1',
        [sessionId],
      )
    ).rows[0]?.status;

  it('AC-09-2 / SC-08: 대화 상대 응답이 PARTNER로 저장되고, 모킹은 언어·난이도·테마·최근 발화를 받는다', async () => {
    const me = await learner();
    const soccer = await createTheme('축구', 'CUSTOM');
    const sid = await createSession(me.id, {
      themeId: soccer,
      targetLanguage: 'JA',
      difficultyLevel: 'MIDDLE_SCHOOL',
    });
    await addUtterances(sid, 1, 'LEARNER', new Date('2026-12-03T00:50:00Z'));
    await addUtterances(sid, 1, 'PARTNER', new Date('2026-12-03T00:51:00Z'));

    const res = await speak(me.cookie, sid, { text: 'こんにちは' });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      learnerUtterance: {
        id: expect.any(String),
        speaker: 'LEARNER',
        text: 'こんにちは',
        spokenAt: NOW,
      },
      partnerUtterance: {
        id: expect.any(String),
        speaker: 'PARTNER',
        text: 'Nice! Tell me more.',
        spokenAt: NOW,
      },
      learnerUtteranceCount: 2,
    });
    expect(await rowsOf(sid)).toEqual([
      { speaker: 'LEARNER', text: 'utterance 1' },
      { speaker: 'PARTNER', text: 'utterance 1' },
      { speaker: 'LEARNER', text: 'こんにちは' },
      { speaker: 'PARTNER', text: 'Nice! Tell me more.' },
    ]);

    expect(generatePartnerReply).toHaveBeenCalledTimes(1);
    const input = vi.mocked(generatePartnerReply).mock.calls[0]?.[0];
    expect(input).toMatchObject({
      targetLanguage: 'JA',
      difficultyLevel: 'MIDDLE_SCHOOL',
      themeName: '축구',
    });
    // 최근 발화는 시간순이고 마지막이 방금 한 발화다
    expect(
      input?.recentUtterances.map(({ speaker, text }) => ({ speaker, text })),
    ).toEqual([
      { speaker: 'LEARNER', text: 'utterance 1' },
      { speaker: 'PARTNER', text: 'utterance 1' },
      { speaker: 'LEARNER', text: 'こんにちは' },
    ]);
    expect(generateCorrections).not.toHaveBeenCalled();
  });

  it('AC-09-5 / SC-15: 모킹이 throw하면 502 PARTNER_REPLY_FAILED, 키가 새지 않고 LEARNER 발화는 남으며 다음 발화는 정상이다', async () => {
    const logs = captureLogs();
    const me = await learner();
    const sid = await createSession(me.id);
    vi.mocked(generatePartnerReply).mockRejectedValueOnce(
      new Error('sk-ant-xxx boom'),
    );

    const res = await speak(me.cookie, sid, { text: 'first try' });
    expect(res.status).toBe(502);
    expect(res.body).toEqual(PARTNER_FAILED);
    expect(JSON.stringify(res.body)).not.toContain('sk-ant');
    expect(await rowsOf(sid)).toEqual([
      { speaker: 'LEARNER', text: 'first try' },
    ]);
    expect(await statusOf(sid)).toBe('IN_PROGRESS');

    // SC-15 대체 흐름: 다시 말하면 정상 진행된다
    const retry = await speak(me.cookie, sid, { text: 'second try' });
    expect(retry.status).toBe(201);
    expect(retry.body.partnerUtterance.text).toBe('Nice! Tell me more.');
    expect(retry.body.learnerUtteranceCount).toBe(2);
    expect(await rowsOf(sid)).toEqual([
      { speaker: 'LEARNER', text: 'first try' },
      { speaker: 'LEARNER', text: 'second try' },
      { speaker: 'PARTNER', text: 'Nice! Tell me more.' },
    ]);

    await vi.waitFor(() => {
      expect(logs.lines().some((l) => l.event === 'http_request')).toBe(true);
    });
    expect(logs.raw()).not.toContain('sk-ant');
    expect(logs.raw()).not.toContain('first try');
  });

  it.each([
    ['빈 문자열', ''],
    ['공백만', '  \n '],
  ])(
    '응답이 %s이면 502이고 PARTNER 발화가 저장되지 않는다',
    async (_label, reply) => {
      const me = await learner();
      const sid = await createSession(me.id);
      vi.mocked(generatePartnerReply).mockResolvedValueOnce(reply);
      const res = await speak(me.cookie, sid, { text: 'hello' });
      expect(res.status).toBe(502);
      expect(res.body).toEqual(PARTNER_FAILED);
      expect(await rowsOf(sid)).toEqual([
        { speaker: 'LEARNER', text: 'hello' },
      ]);
    },
  );

  it.each([
    ['600자', 'b'.repeat(600), 'b'.repeat(500)],
    ['이모지 600개 (코드 포인트 기준)', '😀'.repeat(600), '😀'.repeat(500)],
    ['앞뒤 공백', '  Good job!  ', 'Good job!'],
  ])(
    '4장 결정 7: 응답이 %s이면 trim 후 500자 이내로 저장된다',
    async (_label, reply, stored) => {
      const me = await learner();
      const sid = await createSession(me.id);
      vi.mocked(generatePartnerReply).mockResolvedValueOnce(reply);
      const res = await speak(me.cookie, sid, { text: 'hello' });
      expect(res.status).toBe(201);
      expect(res.body.partnerUtterance.text).toBe(stored);
      expect((await rowsOf(sid))[1]).toEqual({
        speaker: 'PARTNER',
        text: stored,
      });
    },
  );

  it('BR-13: 응답을 기다리는 사이 세션이 끝나면 409이고 PARTNER 발화가 붙지 않는다', async () => {
    const me = await learner();
    const sid = await createSession(me.id);
    vi.mocked(generatePartnerReply).mockImplementationOnce(async () => {
      await pool.query(
        "UPDATE learning_session SET status = 'COMPLETED', ended_at = $2 WHERE id = $1",
        [sid, new Date(NOW)],
      );
      return 'late reply';
    });
    const res = await speak(me.cookie, sid, { text: 'hello' });
    expect(res.status).toBe(409);
    expect(res.body).toEqual(NOT_IN_PROGRESS);
    expect(await rowsOf(sid)).toEqual([{ speaker: 'LEARNER', text: 'hello' }]);
  });

  it('DA-07 보조: Claude 호출 중에는 빌려 간 DB 커넥션이 없고, LEARNER 발화는 이미 커밋돼 있다', async () => {
    const me = await learner();
    const sid = await createSession(me.id);
    const borrowed: number[] = [];
    let committed: unknown;
    vi.mocked(generatePartnerReply).mockImplementationOnce(async () => {
      borrowed.push(pool.totalCount - pool.idleCount);
      committed = await rowsOf(sid);
      return 'ok';
    });
    const res = await speak(me.cookie, sid, { text: 'hello' });
    expect(res.status).toBe(201);
    expect(borrowed).toEqual([0]);
    expect(committed).toEqual([{ speaker: 'LEARNER', text: 'hello' }]);
  });
});

describe('BE-16 partner_reply 응답 지연 로그 (FR-15, NFR-01)', () => {
  const partnerLines = (logs: ReturnType<typeof captureLogs>) =>
    logs.lines().filter((l) => l.event === 'partner_reply');
  const expectTiming = (line: Record<string, unknown> | undefined) => {
    const { durationMs, claudeMs } = line as {
      durationMs: number;
      claudeMs: number;
    };
    expect(typeof durationMs).toBe('number');
    expect(typeof claudeMs).toBe('number');
    expect(claudeMs).toBeGreaterThanOrEqual(0);
    expect(durationMs).toBeGreaterThanOrEqual(claudeMs);
  };

  it('AC-15-1: 발화 1건마다 partner_reply 1줄 (info, ok true, durationMs ≥ claudeMs ≥ 0), 텍스트는 없다', async () => {
    const logs = captureLogs();
    const me = await learner();
    const sid = await createSession(me.id);
    vi.mocked(generatePartnerReply).mockResolvedValueOnce('partner-secret-1');

    const res = await speak(me.cookie, sid, { text: 'learner-secret-1' });
    expect(res.status).toBe(201);
    // 로그인 요청의 http_request도 잡히므로 발화 라우트로 고른다
    const isSpeak = (l: Record<string, unknown>) =>
      l.event === 'http_request' && l.path === '/api/sessions/:id/utterances';
    await vi.waitFor(() => {
      expect(logs.lines().some(isSpeak)).toBe(true);
    });
    const lines = partnerLines(logs);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      level: 'info',
      reqId: expect.any(String),
      memberId: me.id,
      sessionId: sid,
      ok: true,
    });
    expectTiming(lines[0]);
    // 같은 요청의 http_request와 reqId로 이어진다
    expect(lines[0]?.reqId).toBe(logs.lines().find(isSpeak)?.reqId);

    const second = await speak(me.cookie, sid, { text: 'learner-secret-2' });
    expect(second.status).toBe(201);
    expect(partnerLines(logs)).toHaveLength(2);

    expect(logs.raw()).not.toContain('learner-secret');
    expect(logs.raw()).not.toContain('partner-secret');
  });

  it('AC-15-1: Claude 호출이 실패해도 1줄 (warn, ok false)이고 텍스트·오류 메시지가 없다', async () => {
    const logs = captureLogs();
    const me = await learner();
    const sid = await createSession(me.id);
    vi.mocked(generatePartnerReply).mockRejectedValueOnce(
      new Error('sk-ant-xxx boom'),
    );

    const res = await speak(me.cookie, sid, { text: 'learner-secret-3' });
    expect(res.status).toBe(502);
    const lines = partnerLines(logs);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      level: 'warn',
      memberId: me.id,
      sessionId: sid,
      ok: false,
    });
    expectTiming(lines[0]);
    expect(logs.raw()).not.toContain('learner-secret');
    expect(logs.raw()).not.toContain('sk-ant');
  });

  it('AC-15-1: 발화가 저장되지 않는 요청(409·404·400)은 Claude를 부르지 않으므로 partner_reply가 없다', async () => {
    const logs = captureLogs();
    const me = await learner();
    const done = await createSession(me.id, { status: 'COMPLETED' });
    const sid = await createSession(me.id);
    expect((await speak(me.cookie, done, { text: 'hi' })).status).toBe(409);
    expect((await speak(me.cookie, '999999', { text: 'hi' })).status).toBe(404);
    expect((await speak(me.cookie, sid, { text: ' ' })).status).toBe(400);
    expect(partnerLines(logs)).toEqual([]);
    expect(generatePartnerReply).not.toHaveBeenCalled();
  });
});

describe('BE-18 POST /api/sessions/:id/greeting (통화 시작 인사)', () => {
  const greet = (cookie: string | undefined, sessionId: string) =>
    api('POST', `/api/sessions/${sessionId}/greeting`, { cookie });
  const partnerRows = async (sessionId: string) =>
    (
      await pool.query<{ speaker: string; text: string }>(
        'SELECT speaker, text FROM utterance WHERE session_id = $1 ORDER BY spoken_at, id',
        [sessionId],
      )
    ).rows;

  it('대화 상대 인사가 PARTNER 발화로 저장되고, 모킹은 greeting과 세션 정보를 받는다', async () => {
    vi.mocked(generatePartnerReply).mockResolvedValue(
      'Hi! Do you like to travel?',
    );
    const me = await learner();
    const sid = await createSession(me.id, { targetLanguage: 'EN' });

    const res = await greet(me.cookie, sid);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      partnerUtterance: {
        id: expect.any(String),
        speaker: 'PARTNER',
        text: 'Hi! Do you like to travel?',
        spokenAt: NOW,
      },
    });
    expect(await partnerRows(sid)).toEqual([
      { speaker: 'PARTNER', text: 'Hi! Do you like to travel?' },
    ]);
    expect(generatePartnerReply).toHaveBeenCalledWith(
      expect.objectContaining({
        targetLanguage: 'EN',
        recentUtterances: [],
        greeting: true,
      }),
    );
  });

  it('도장 인정 발화 수(LEARNER)는 늘지 않는다', async () => {
    const me = await learner();
    const sid = await createSession(me.id);
    await greet(me.cookie, sid);
    const res = await current(me.cookie);
    expect(res.body.learningSession.learnerUtteranceCount).toBe(0);
  });

  it('Claude 실패는 502, 아무것도 저장하지 않는다', async () => {
    vi.mocked(generatePartnerReply).mockRejectedValue(new Error('down'));
    const me = await learner();
    const sid = await createSession(me.id);
    const res = await greet(me.cookie, sid);
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('PARTNER_REPLY_FAILED');
    expect(await partnerRows(sid)).toEqual([]);
  });

  it('남의 세션·없는 세션은 404, 끝난 세션은 409, Claude를 부르지 않는다', async () => {
    const me = await learner();
    const other = await createLoggedIn({ loginId: 'other1' });
    const othersId = await createSession(other.id);
    const done = await createSession(me.id, {
      status: 'COMPLETED',
      endedAt: new Date(),
    });
    expect((await greet(me.cookie, othersId)).body).toEqual(NOT_FOUND);
    expect((await greet(me.cookie, '999999')).body).toEqual(NOT_FOUND);
    expect((await greet(me.cookie, done)).body).toEqual(NOT_IN_PROGRESS);
    expect(generatePartnerReply).not.toHaveBeenCalled();
  });

  it('로그인 안 함 401, 관리자 403', async () => {
    const me = await learner();
    const sid = await createSession(me.id);
    expect((await greet(undefined, sid)).body).toEqual(UNAUTH);
    expect((await greet((await admin()).cookie, sid)).body).toEqual(FORBIDDEN);
  });
});
