import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  generateCorrections,
  generatePartnerReply,
} from '../src/claude/client.ts';
import { pool } from '../src/db.ts';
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

const START = '2026-12-03T00:50:00.000Z';
const NOW = '2026-12-03T01:00:00.000Z'; // KST 2026-12-03 10:00

beforeEach(() => {
  vi.mocked(generatePartnerReply)
    .mockReset()
    .mockResolvedValue('Nice! Tell me more.');
  vi.mocked(generateCorrections).mockReset().mockResolvedValue([]);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

const err = (code: string, message: string) => ({ error: { code, message } });
const FORBIDDEN = err('FORBIDDEN', '권한이 없어요.');
const UNAUTH = err('UNAUTHENTICATED', '로그인이 필요해요.');
const NOT_FOUND = err('NOT_FOUND', '찾을 수 없어요.');

const learner = () => createLoggedIn({ loginId: 'mj2012', nickname: '민준' });
const end = (cookie: string | undefined, sessionId: string) =>
  api('POST', `/api/sessions/${sessionId}/end`, { cookie });

const count = async (sql: string, params: unknown[] = []) =>
  (await pool.query<{ n: number }>(`SELECT count(*)::int AS n ${sql}`, params))
    .rows[0]?.n;
const reportCount = (sessionId: string) =>
  count('FROM learning_report WHERE session_id = $1', [sessionId]);
const stamps = async (memberId: string) =>
  (
    await pool.query<{ study_date: string; session_id: string }>(
      'SELECT study_date, session_id FROM stamp WHERE member_id = $1 ORDER BY study_date',
      [memberId],
    )
  ).rows;
const sessionRow = async (sessionId: string) =>
  (
    await pool.query<{ status: string; ended_at: Date | null }>(
      'SELECT status, ended_at FROM learning_session WHERE id = $1',
      [sessionId],
    )
  ).rows[0];
/** 진행 중 세션에 LEARNER 발화 n개를 넣는다. */
const sessionWith = async (
  memberId: string,
  learnerCount: number,
  opts: Parameters<typeof createSession>[1] = {},
) => {
  const sid = await createSession(memberId, {
    startedAt: new Date(START),
    ...opts,
  });
  const ids = await addUtterances(
    sid,
    learnerCount,
    'LEARNER',
    opts.startedAt ?? new Date(START),
  );
  return { sid, ids };
};

describe('BE-12 POST /api/sessions/:id/end (FR-10, FR-12)', () => {
  it('AC-10-1 / AC-10-2 / BR-08 / SC-09: 종료하면 COMPLETED·endedAt이 기록되고 교정 0건이어도 리포트가 1개 생긴다', async () => {
    const me = await learner();
    const travel = await createTheme('여행');
    const { sid, ids } = await sessionWith(me.id, 2, {
      themeId: travel,
      targetLanguage: 'JA',
      difficultyLevel: 'MIDDLE_SCHOOL',
    });
    await addUtterances(sid, 1, 'PARTNER', new Date(START));

    const res = await end(me.cookie, sid);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      learningSession: {
        id: sid,
        targetLanguage: 'JA',
        difficultyLevel: 'MIDDLE_SCHOOL',
        theme: { id: travel, name: '여행', type: 'PRESET' },
        status: 'COMPLETED',
        startedAt: START,
        endedAt: NOW,
      },
      report: {
        id: expect.any(String),
        sessionId: sid,
        createdAt: expect.any(String),
        corrections: [],
      },
      isStampAwarded: false,
      hasStampToday: false,
      streak: 0,
    });
    expect(await sessionRow(sid)).toEqual({
      status: 'COMPLETED',
      ended_at: new Date(NOW),
    });
    expect(await reportCount(sid)).toBe(1);
    expect(await count('FROM correction')).toBe(0);
    // 교정 요청에는 LEARNER 발화만 간다
    expect(generateCorrections).toHaveBeenCalledTimes(1);
    expect(generateCorrections).toHaveBeenCalledWith({
      targetLanguage: 'JA',
      difficultyLevel: 'MIDDLE_SCHOOL',
      learnerUtterances: [
        { id: ids[0], text: 'utterance 1' },
        { id: ids[1], text: 'utterance 2' },
      ],
    });
    expect(generatePartnerReply).not.toHaveBeenCalled();
  });

  it('A-06: LEARNER 발화가 없으면 교정을 요청하지 않고 빈 리포트를 만든다', async () => {
    const me = await learner();
    const { sid } = await sessionWith(me.id, 0);
    await addUtterances(sid, 2, 'PARTNER', new Date(START));
    const res = await end(me.cookie, sid);
    expect(res.status).toBe(200);
    expect(res.body.report.corrections).toEqual([]);
    expect(await reportCount(sid)).toBe(1);
    expect(generateCorrections).not.toHaveBeenCalled();
  });

  it('AC-10-3 / BR-15: PARTNER·없는 id·다른 세션 발화를 가리키는 교정은 버리고 LEARNER 건만 저장한다', async () => {
    const logs = captureLogs();
    const me = await learner();
    const { sid, ids } = await sessionWith(me.id, 3);
    const [partner] = await addUtterances(sid, 1, 'PARTNER', new Date(START));
    const other = await createLoggedIn({ loginId: 'kid01' });
    const { ids: otherIds } = await sessionWith(other.id, 1);
    const draft = (utteranceId: string | undefined, n: number) => ({
      utteranceId: utteranceId ?? '',
      originalText: `utterance ${n}`,
      correctedText: `fixed ${n}`,
    });
    vi.mocked(generateCorrections).mockResolvedValueOnce([
      draft(ids[2], 3),
      draft(partner, 1),
      draft('999999', 9),
      draft(otherIds[0], 1),
      draft(ids[0], 1),
    ]);

    const res = await end(me.cookie, sid);
    expect(res.status).toBe(200);
    // 교정은 id 순 (저장 순서)
    expect(res.body.report.corrections).toEqual([
      {
        id: expect.any(String),
        utteranceId: ids[2],
        originalText: 'utterance 3',
        correctedText: 'fixed 3',
      },
      {
        id: expect.any(String),
        utteranceId: ids[0],
        originalText: 'utterance 1',
        correctedText: 'fixed 1',
      },
    ]);
    const { rows } = await pool.query(
      'SELECT id, report_id, utterance_id, original_text, corrected_text FROM correction ORDER BY id',
    );
    expect(rows).toEqual(
      res.body.report.corrections.map(
        (c: {
          id: string;
          utteranceId: string;
          originalText: string;
          correctedText: string;
        }) => ({
          id: c.id,
          report_id: res.body.report.id,
          utterance_id: c.utteranceId,
          original_text: c.originalText,
          corrected_text: c.correctedText,
        }),
      ),
    );

    const line = logs.lines().find((l) => l.event === 'corrections');
    expect(line).toMatchObject({
      level: 'info',
      memberId: me.id,
      sessionId: sid,
      ok: true,
      count: 2,
      claudeMs: expect.any(Number),
    });
    expect(logs.raw()).not.toContain('utterance 1');
    expect(logs.raw()).not.toContain('fixed');
  });

  it('AC-10-4 / SC-16: 교정 생성이 실패해도 200·COMPLETED·교정 0건이고, 발화 5개면 도장이 생기며 error 로그에 텍스트가 없다', async () => {
    const logs = captureLogs();
    const me = await learner();
    const { sid } = await sessionWith(me.id, 5);
    vi.mocked(generateCorrections).mockRejectedValueOnce(
      new Error('sk-ant-xxx boom utterance 1'),
    );

    const res = await end(me.cookie, sid);
    expect(res.status).toBe(200);
    expect(res.body.learningSession.status).toBe('COMPLETED');
    expect(res.body.report.corrections).toEqual([]);
    expect(res.body).toMatchObject({
      isStampAwarded: true,
      hasStampToday: true,
      streak: 1,
    });
    expect((await sessionRow(sid))?.status).toBe('COMPLETED');
    expect(await reportCount(sid)).toBe(1);
    expect(await count('FROM correction')).toBe(0);
    expect(await stamps(me.id)).toEqual([
      { study_date: '2026-12-03', session_id: sid },
    ]);

    const errors = logs
      .lines()
      .filter((l) => l.event === 'corrections' && l.level === 'error');
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({
      memberId: me.id,
      sessionId: sid,
      ok: false,
      count: 0,
    });
    expect(logs.raw()).not.toContain('utterance 1');
    expect(logs.raw()).not.toContain('sk-ant');
  });

  it('AC-10-4: Error가 아닌 값으로 실패해도 200이고 errorName에 그 타입을 남긴다', async () => {
    const logs = captureLogs();
    const me = await learner();
    const { sid } = await sessionWith(me.id, 1);
    vi.mocked(generateCorrections).mockRejectedValueOnce('boom');
    const res = await end(me.cookie, sid);
    expect(res.status).toBe(200);
    expect(res.body.report.corrections).toEqual([]);
    expect(logs.lines().find((l) => l.event === 'corrections')).toMatchObject({
      level: 'error',
      ok: false,
      count: 0,
      errorName: 'string',
    });
  });

  it('AC-10-4: 교정 저장이 실패하면 교정 전체가 롤백되고 종료는 200으로 끝난다', async () => {
    const logs = captureLogs();
    const me = await learner();
    const { sid, ids } = await sessionWith(me.id, 2);
    vi.mocked(generateCorrections).mockResolvedValueOnce([
      {
        utteranceId: ids[0] ?? '',
        originalText: 'utterance 1',
        correctedText: 'fixed 1',
      },
      // NOT NULL 위반으로 INSERT가 실패하게 만든다
      {
        utteranceId: ids[1] ?? '',
        originalText: 'utterance 2',
        correctedText: null as unknown as string,
      },
    ]);
    const res = await end(me.cookie, sid);
    expect(res.status).toBe(200);
    expect(res.body.learningSession.status).toBe('COMPLETED');
    expect(res.body.report.corrections).toEqual([]);
    expect(await count('FROM correction')).toBe(0);
    expect(logs.lines().find((l) => l.event === 'corrections')).toMatchObject({
      level: 'error',
      ok: false,
      count: 0,
      claudeMs: expect.any(Number),
    });
  });

  it('AC-10-6 / SC-12: 다시 호출하면 같은 리포트·도장 결과를 주고 행과 Claude 호출이 늘지 않는다', async () => {
    const me = await learner();
    const { sid, ids } = await sessionWith(me.id, 5);
    vi.mocked(generateCorrections).mockResolvedValueOnce([
      {
        utteranceId: ids[1] ?? '',
        originalText: 'utterance 2',
        correctedText: 'fixed 2',
      },
    ]);
    const first = await end(me.cookie, sid);
    expect(first.status).toBe(200);
    expect(first.body.isStampAwarded).toBe(true);

    vi.setSystemTime('2026-12-03T02:00:00.000Z');
    const second = await end(me.cookie, sid);
    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
    expect(second.body.learningSession.endedAt).toBe(NOW);
    expect(await reportCount(sid)).toBe(1);
    expect(await count('FROM correction')).toBe(1);
    expect(await stamps(me.id)).toHaveLength(1);
    expect(generateCorrections).toHaveBeenCalledTimes(1);
  });

  it('AC-10-7 / AC-11-4: 응답의 isStampAwarded·hasStampToday·streak이 도장 기록과 맞는다 (어제 도장 + 오늘 인정 → streak 2)', async () => {
    const me = await learner();
    const yesterday = await createSession(me.id, { status: 'COMPLETED' });
    await pool.query(
      "INSERT INTO stamp (member_id, study_date, session_id) VALUES ($1, '2026-12-02', $2)",
      [me.id, yesterday],
    );
    const { sid } = await sessionWith(me.id, 5);

    const res = await end(me.cookie, sid);
    expect(res.status).toBe(200);
    expect(res.body.isStampAwarded).toBe(true);
    expect(res.body.hasStampToday).toBe(true);
    expect(res.body.streak).toBe(2);
    expect(await stamps(me.id)).toEqual([
      { study_date: '2026-12-02', session_id: yesterday },
      { study_date: '2026-12-03', session_id: sid },
    ]);
  });

  describe('BR-10 도장 판정', () => {
    it('BR-10 / AC-12-1 / AC-12-4: LEARNER 4개(PARTNER는 세지 않음)면 도장이 없고 isStampAwarded false', async () => {
      const me = await learner();
      const { sid } = await sessionWith(me.id, 4);
      await addUtterances(sid, 3, 'PARTNER', new Date(START));
      const res = await end(me.cookie, sid);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        isStampAwarded: false,
        hasStampToday: false,
        streak: 0,
      });
      expect(await stamps(me.id)).toEqual([]);
    });

    it('BR-09 / BR-10 / AC-12-2 / AC-12-3 / AC-12-4 / SC-11: KST 10:00과 15:00에 각각 인정 세션을 끝내면 도장은 1개이고 근거는 첫 세션이다', async () => {
      const me = await learner();
      const first = await sessionWith(me.id, 5, {
        startedAt: new Date('2026-12-02T00:50:00Z'),
      });
      vi.setSystemTime('2026-12-02T01:00:00.000Z');
      const r1 = await end(me.cookie, first.sid);
      expect(r1.body).toMatchObject({
        isStampAwarded: true,
        hasStampToday: true,
        streak: 1,
      });

      const second = await sessionWith(me.id, 5, {
        startedAt: new Date('2026-12-02T05:50:00Z'),
      });
      vi.setSystemTime('2026-12-02T06:00:00.000Z');
      const r2 = await end(me.cookie, second.sid);
      expect(r2.status).toBe(200);
      expect(r2.body).toMatchObject({
        isStampAwarded: false,
        hasStampToday: true,
        streak: 1,
      });
      expect(await stamps(me.id)).toEqual([
        { study_date: '2026-12-02', session_id: first.sid },
      ]);
    });

    it('BR-10 / NFR-12 / AC-12-4: KST 23:50에 시작해 00:10에 끝나면 도장 날짜는 종료 시각 기준 2026-12-03', async () => {
      const me = await learner();
      const { sid } = await sessionWith(me.id, 5, {
        startedAt: new Date('2026-12-02T14:50:00Z'),
      });
      vi.setSystemTime('2026-12-02T15:10:00.000Z');
      const res = await end(me.cookie, sid);
      expect(res.status).toBe(200);
      expect(res.body.isStampAwarded).toBe(true);
      expect(await stamps(me.id)).toEqual([
        { study_date: '2026-12-03', session_id: sid },
      ]);
    });
  });

  describe('원칙 4.4 동시성', () => {
    it('같은 세션에 end 2건을 동시에 보내면 둘 다 200·같은 리포트이고 리포트·도장은 1행이다', async () => {
      const me = await learner();
      const { sid } = await sessionWith(me.id, 5);
      const [a, b] = await Promise.all([
        end(me.cookie, sid),
        end(me.cookie, sid),
      ]);
      expect(a.status).toBe(200);
      expect(b.status).toBe(200);
      expect(a.body.report.id).toBe(b.body.report.id);
      expect(a.body.isStampAwarded).toBe(b.body.isStampAwarded);
      expect(await reportCount(sid)).toBe(1);
      expect((await stamps(me.id)).length).toBeLessThanOrEqual(1);
      expect(generateCorrections).toHaveBeenCalledTimes(1);
    });

    it('AC-12-2: 클라이언트 2개가 같은 회원·같은 날짜 도장을 ON CONFLICT로 동시에 넣으면 1행만 남는다', async () => {
      const me = await learner();
      const s1 = await createSession(me.id, { status: 'COMPLETED' });
      const s2 = await createSession(me.id, { status: 'COMPLETED' });
      const sql =
        "INSERT INTO stamp (member_id, study_date, session_id) VALUES ($1, '2026-12-03', $2) ON CONFLICT DO NOTHING";
      const c1 = await pool.connect();
      const c2 = await pool.connect();
      try {
        await c1.query('BEGIN');
        await c2.query('BEGIN');
        const r1 = await c1.query(sql, [me.id, s1]);
        // c2는 c1의 커밋을 기다렸다가 충돌을 보고 건너뛴다
        const pending = c2.query(sql, [me.id, s2]);
        await c1.query('COMMIT');
        const r2 = await pending;
        await c2.query('COMMIT');
        expect([r1.rowCount, r2.rowCount]).toEqual([1, 0]);
      } finally {
        c1.release();
        c2.release();
      }
      expect(await stamps(me.id)).toEqual([
        { study_date: '2026-12-03', session_id: s1 },
      ]);
    });
  });

  describe('권한 (SC-18)', () => {
    it('타인 세션·없는 id·형식 오류는 404이고 세션이 바뀌지 않는다', async () => {
      const me = await learner();
      const other = await createLoggedIn({ loginId: 'kid01' });
      const { sid } = await sessionWith(other.id, 5);
      for (const id of [sid, '999999', 'abc']) {
        const res = await end(me.cookie, id);
        expect(res.status).toBe(404);
        expect(res.body).toEqual(NOT_FOUND);
      }
      expect(await sessionRow(sid)).toEqual({
        status: 'IN_PROGRESS',
        ended_at: null,
      });
      expect(await count('FROM learning_report')).toBe(0);
      expect(await count('FROM stamp')).toBe(0);
      expect(generateCorrections).not.toHaveBeenCalled();
    });

    it('ADMIN이면 403, 로그인하지 않으면 401이고 세션이 바뀌지 않는다', async () => {
      const me = await learner();
      const admin = await createLoggedIn({ loginId: 'admin', role: 'ADMIN' });
      const { sid } = await sessionWith(me.id, 5);

      const forbidden = await end(admin.cookie, sid);
      expect(forbidden.status).toBe(403);
      expect(forbidden.body).toEqual(FORBIDDEN);
      const unauth = await end(undefined, sid);
      expect(unauth.status).toBe(401);
      expect(unauth.body).toEqual(UNAUTH);

      expect((await sessionRow(sid))?.status).toBe('IN_PROGRESS');
      expect(await count('FROM learning_report')).toBe(0);
    });
  });

  it('DA-07 보조: 교정 생성 중에는 빌려 간 DB 커넥션이 없고 종료는 이미 커밋돼 있다', async () => {
    const me = await learner();
    const { sid } = await sessionWith(me.id, 5);
    const borrowed: number[] = [];
    let seen: unknown;
    vi.mocked(generateCorrections).mockImplementationOnce(async () => {
      borrowed.push(pool.totalCount - pool.idleCount);
      seen = {
        session: await sessionRow(sid),
        reports: await reportCount(sid),
        stamps: (await stamps(me.id)).length,
      };
      return [];
    });
    const res = await end(me.cookie, sid);
    expect(res.status).toBe(200);
    expect(borrowed).toEqual([0]);
    expect(seen).toEqual({
      session: { status: 'COMPLETED', ended_at: new Date(NOW) },
      reports: 1,
      stamps: 1,
    });
  });
});

describe('BE-13 GET /api/sessions/:id/report (FR-11, SC-09)', () => {
  const report = (cookie: string | undefined, sessionId: string) =>
    api('GET', `/api/sessions/${sessionId}/report`, { cookie });

  it('AC-11-1 / SC-09: 끝난 세션의 리포트는 세션과 교정 쌍(originalText → correctedText)을 id 순으로 준다', async () => {
    const me = await learner();
    const { sid, ids } = await sessionWith(me.id, 3);
    vi.mocked(generateCorrections).mockResolvedValueOnce([
      {
        utteranceId: ids[2] ?? '',
        originalText: 'utterance 3',
        correctedText: 'fixed 3',
      },
      {
        utteranceId: ids[0] ?? '',
        originalText: 'utterance 1',
        correctedText: 'fixed 1',
      },
    ]);
    const ended = await end(me.cookie, sid);
    expect(ended.status).toBe(200);

    vi.setSystemTime('2026-12-03T05:00:00.000Z');
    const res = await report(me.cookie, sid);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      learningSession: ended.body.learningSession,
      report: ended.body.report,
    });
    expect(res.body.report.corrections).toEqual([
      {
        id: expect.any(String),
        utteranceId: ids[2],
        originalText: 'utterance 3',
        correctedText: 'fixed 3',
      },
      {
        id: expect.any(String),
        utteranceId: ids[0],
        originalText: 'utterance 1',
        correctedText: 'fixed 1',
      },
    ]);
    expect(res.body.learningSession).toMatchObject({
      id: sid,
      status: 'COMPLETED',
      endedAt: NOW,
    });
    // 조회는 교정을 다시 만들지 않는다
    expect(generateCorrections).toHaveBeenCalledTimes(1);
    expect(await reportCount(sid)).toBe(1);
  });

  it('AC-11-1 / AC-11-2: 교정이 없는 리포트는 corrections가 빈 배열이다', async () => {
    const me = await learner();
    const { sid } = await sessionWith(me.id, 1);
    await end(me.cookie, sid);
    const res = await report(me.cookie, sid);
    expect(res.status).toBe(200);
    expect(res.body.report).toEqual({
      id: expect.any(String),
      sessionId: sid,
      createdAt: expect.any(String),
      corrections: [],
    });
  });

  it('AC-11-3 / SC-18 #4: 타인의 리포트는 404이고 내용이 새지 않는다', async () => {
    const owner = await createLoggedIn({ loginId: 'owner01' });
    const { sid } = await sessionWith(owner.id, 2);
    expect((await end(owner.cookie, sid)).status).toBe(200);

    const kid = await createLoggedIn({ loginId: 'kid01' });
    const res = await report(kid.cookie, sid);
    expect(res.status).toBe(404);
    expect(res.body).toEqual(NOT_FOUND);
  });

  it('AC-11-3 / 4장 결정 5: 본인의 IN_PROGRESS 세션 리포트는 404', async () => {
    const me = await learner();
    const { sid } = await sessionWith(me.id, 2);
    const res = await report(me.cookie, sid);
    expect(res.status).toBe(404);
    expect(res.body).toEqual(NOT_FOUND);
  });

  it('AC-11-3: COMPLETED여도 리포트 행이 없으면 404', async () => {
    const me = await learner();
    const sid = await createSession(me.id, { status: 'COMPLETED' });
    const res = await report(me.cookie, sid);
    expect(res.status).toBe(404);
    expect(res.body).toEqual(NOT_FOUND);
  });

  it.each([
    ['없는 id', '999999'],
    ['형식 오류', 'abc'],
  ])('AC-11-3: %s는 404', async (_label, id) => {
    const me = await learner();
    const res = await report(me.cookie, id);
    expect(res.status).toBe(404);
    expect(res.body).toEqual(NOT_FOUND);
  });

  it('4장 결정 5: ADMIN이면 403, 로그인하지 않으면 401', async () => {
    const me = await learner();
    const { sid } = await sessionWith(me.id, 1);
    await end(me.cookie, sid);
    const admin = await createLoggedIn({ loginId: 'admin', role: 'ADMIN' });
    const forbidden = await report(admin.cookie, sid);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body).toEqual(FORBIDDEN);
    const unauth = await report(undefined, sid);
    expect(unauth.status).toBe(401);
    expect(unauth.body).toEqual(UNAUTH);
  });
});
