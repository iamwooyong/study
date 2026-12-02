import { generateCorrections } from '../../claude/client.ts';
import { filterCorrections } from '../../claude/parse.ts';
import { query, withTransaction } from '../../db.ts';
import type {
  DifficultyLevel,
  SessionStatus,
  Speaker,
  TargetLanguage,
} from '../../domain/enums.ts';
import { isQualifyingSession } from '../../domain/rules.ts';
import { toStudyDate } from '../../domain/study-date.ts';
import { AppError } from '../../http/errors.ts';
import { log } from '../../log.ts';
import { getStampSummary } from '../me/service.ts';
import { type LearningSession, loadLearningSession } from './service.ts';

export type LearningReport = {
  id: string;
  sessionId: string;
  createdAt: Date;
  corrections: {
    id: string;
    utteranceId: string;
    originalText: string;
    correctedText: string;
  }[];
};

type SessionUtterance = { id: string; speaker: Speaker; text: string };

type Completed = {
  memberId: string;
  sessionId: string;
  reportId: string;
  targetLanguage: TargetLanguage;
  difficultyLevel: DifficultyLevel;
  utterances: SessionUtterance[];
};

// 처리 순서는 원칙 2.3: 종료·리포트·도장 커밋 → (트랜잭션 밖) 교정 생성 → 응답
export async function endLearningSession(input: {
  memberId: string;
  sessionId: string;
  now: Date;
  reqId: string;
}): Promise<{
  learningSession: LearningSession;
  report: LearningReport;
  isStampAwarded: boolean;
  hasStampToday: boolean;
  streak: number;
}> {
  const completed = await withTransaction(async (client) => {
    const updated = await client.query<{
      targetLanguage: TargetLanguage;
      difficultyLevel: DifficultyLevel;
    }>(
      `UPDATE learning_session SET status = 'COMPLETED', ended_at = $3
       WHERE id = $1 AND member_id = $2 AND status = 'IN_PROGRESS'
       RETURNING target_language AS "targetLanguage", difficulty_level AS "difficultyLevel"`,
      [input.sessionId, input.memberId, input.now],
    );
    const session = updated.rows[0];
    if (!session) return null;
    const { rows: utterances } = await client.query<SessionUtterance>(
      'SELECT id, speaker, text FROM utterance WHERE session_id = $1 ORDER BY spoken_at, id',
      [input.sessionId],
    );
    const report = await client.query<{ id: string }>(
      'INSERT INTO learning_report (session_id) VALUES ($1) RETURNING id',
      [input.sessionId],
    );
    const reportId = report.rows[0]?.id;
    if (reportId === undefined)
      throw new Error('learning_report insert returned no row');
    const learnerCount = utterances.filter(
      (u) => u.speaker === 'LEARNER',
    ).length;
    if (isQualifyingSession(learnerCount)) {
      // 같은 날 도장이 이미 있으면 남기지 않는다 (BR-10)
      await client.query(
        `INSERT INTO stamp (member_id, study_date, session_id) VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING`,
        [input.memberId, toStudyDate(input.now), input.sessionId],
      );
    }
    return {
      memberId: input.memberId,
      sessionId: input.sessionId,
      reportId,
      ...session,
      utterances,
    };
  });

  if (completed) {
    await saveCorrections(completed, input.reqId);
  } else {
    const found = await query<{ status: SessionStatus }>(
      'SELECT status FROM learning_session WHERE id = $1 AND member_id = $2',
      [input.sessionId, input.memberId],
    );
    // COMPLETED면 멱등 경로: 이미 만든 결과를 그대로 돌려준다 (AC-10-6)
    if (found.rows[0]?.status !== 'COMPLETED') throw new AppError('NOT_FOUND');
  }

  const [learningSession, report, awarded, summary] = await Promise.all([
    loadLearningSession(input.sessionId),
    loadReport(input.sessionId),
    query<{ awarded: boolean }>(
      'SELECT EXISTS (SELECT 1 FROM stamp WHERE session_id = $1) AS awarded',
      [input.sessionId],
    ),
    getStampSummary(input.memberId, input.now),
  ]);
  if (!learningSession || !report)
    throw new Error(`completed session ${input.sessionId} has no report`);
  return {
    learningSession,
    report,
    isStampAwarded: awarded.rows[0]?.awarded ?? false,
    ...summary,
  };
}

// 타인 세션·IN_PROGRESS·없는 id는 모두 404로 같게 응답한다 (AC-11-3, SC-18 #4)
export async function getLearningReport(input: {
  memberId: string;
  sessionId: string;
}): Promise<{ learningSession: LearningSession; report: LearningReport }> {
  const found = await query(
    "SELECT 1 FROM learning_session WHERE id = $1 AND member_id = $2 AND status = 'COMPLETED'",
    [input.sessionId, input.memberId],
  );
  if (found.rows.length === 0) throw new AppError('NOT_FOUND');
  const [learningSession, report] = await Promise.all([
    loadLearningSession(input.sessionId),
    loadReport(input.sessionId),
  ]);
  if (!learningSession || !report) throw new AppError('NOT_FOUND');
  return { learningSession, report };
}

// 교정 실패는 종료를 막지 않는다 (AC-10-4). 로그에 발화·교정 텍스트는 넣지 않는다.
async function saveCorrections(c: Completed, reqId: string): Promise<void> {
  const learnerUtterances = c.utterances
    .filter((u) => u.speaker === 'LEARNER')
    .map((u) => ({ id: u.id, text: u.text }));
  if (learnerUtterances.length === 0) return;
  const fields = { reqId, memberId: c.memberId, sessionId: c.sessionId };
  const start = performance.now();
  let claudeMs: number | undefined;
  try {
    const drafts = await generateCorrections({
      targetLanguage: c.targetLanguage,
      difficultyLevel: c.difficultyLevel,
      learnerUtterances,
    });
    claudeMs = Math.round(performance.now() - start);
    const valid = filterCorrections(drafts, c.utterances);
    if (valid.length > 0) {
      await withTransaction(async (client) => {
        for (const d of valid) {
          await client.query(
            `INSERT INTO correction (report_id, utterance_id, original_text, corrected_text)
             VALUES ($1, $2, $3, $4)`,
            [c.reportId, d.utteranceId, d.originalText, d.correctedText],
          );
        }
      });
    }
    log('info', 'corrections', {
      ...fields,
      claudeMs,
      ok: true,
      count: valid.length,
    });
  } catch (e) {
    log('error', 'corrections', {
      ...fields,
      claudeMs: claudeMs ?? Math.round(performance.now() - start),
      ok: false,
      count: 0,
      errorName: e instanceof Error ? e.name : typeof e,
    });
  }
}

async function loadReport(sessionId: string): Promise<LearningReport | null> {
  const { rows } = await query<LearningReport>(
    `SELECT r.id, r.session_id AS "sessionId", r.created_at AS "createdAt",
       COALESCE(
         json_agg(json_build_object(
           'id', c.id::text, 'utteranceId', c.utterance_id::text,
           'originalText', c.original_text, 'correctedText', c.corrected_text
         ) ORDER BY c.id) FILTER (WHERE c.id IS NOT NULL),
         '[]'::json
       ) AS corrections
     FROM learning_report r LEFT JOIN correction c ON c.report_id = r.id
     WHERE r.session_id = $1
     GROUP BY r.id`,
    [sessionId],
  );
  return rows[0] ?? null;
}
