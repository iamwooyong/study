import { generatePartnerReply } from '../../claude/client.ts';
import { query, withTransaction } from '../../db.ts';
import type {
  DifficultyLevel,
  SessionStatus,
  Speaker,
  TargetLanguage,
} from '../../domain/enums.ts';
import { UTTERANCE_TEXT_MAX_LENGTH } from '../../domain/rules.ts';
import { AppError } from '../../http/errors.ts';
import { log } from '../../log.ts';
import type { Theme } from '../themes/service.ts';

export type LearningSession = {
  id: string;
  targetLanguage: TargetLanguage;
  difficultyLevel: DifficultyLevel;
  theme: Theme;
  status: SessionStatus;
  startedAt: Date;
  endedAt: Date | null;
};

export type Utterance = {
  id: string;
  speaker: Speaker;
  text: string;
  spokenAt: Date;
};

export async function loadLearningSession(
  sessionId: string,
): Promise<LearningSession | null> {
  const { rows } = await query<LearningSession>(
    `SELECT s.id, s.target_language AS "targetLanguage", s.difficulty_level AS "difficultyLevel",
       json_build_object('id', t.id::text, 'name', t.name, 'type', t.type) AS theme,
       s.status, s.started_at AS "startedAt", s.ended_at AS "endedAt"
     FROM learning_session s JOIN theme t ON t.id = s.theme_id
     WHERE s.id = $1`,
    [sessionId],
  );
  return rows[0] ?? null;
}

async function loadOrThrow(sessionId: string): Promise<LearningSession> {
  const session = await loadLearningSession(sessionId);
  if (!session) throw new Error(`learning_session ${sessionId} not found`);
  return session;
}

async function countLearnerUtterances(sessionId: string): Promise<number> {
  const { rows } = await query<{ count: number }>(
    "SELECT count(*)::int AS count FROM utterance WHERE session_id = $1 AND speaker = 'LEARNER'",
    [sessionId],
  );
  return rows[0]?.count ?? 0;
}

// 23505(진행 중 세션 중복)는 잡지 않는다: 롤백으로 CUSTOM 테마도 취소되고 errorHandler가 409로 바꾼다
export async function startLearningSession(input: {
  memberId: string;
  targetLanguage: TargetLanguage;
  difficultyLevel: DifficultyLevel;
  themeId?: string;
  customThemeName?: string;
  now: Date;
}): Promise<LearningSession> {
  const sessionId = await withTransaction(async (client) => {
    const theme =
      input.customThemeName !== undefined
        ? await client.query<{ id: string }>(
            "INSERT INTO theme (name, type) VALUES ($1, 'CUSTOM') RETURNING id",
            [input.customThemeName],
          )
        : await client.query<{ id: string }>(
            "SELECT id FROM theme WHERE id = $1 AND type = 'PRESET'",
            [input.themeId],
          );
    const themeId = theme.rows[0]?.id;
    if (themeId === undefined) throw new AppError('VALIDATION_ERROR');
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO learning_session (member_id, target_language, difficulty_level, theme_id, status, started_at)
       VALUES ($1, $2, $3, $4, 'IN_PROGRESS', $5) RETURNING id`,
      [
        input.memberId,
        input.targetLanguage,
        input.difficultyLevel,
        themeId,
        input.now,
      ],
    );
    return rows[0]?.id;
  });
  if (sessionId === undefined)
    throw new Error('learning_session insert returned no row');
  return loadOrThrow(sessionId);
}

export async function getCurrentLearningSession(memberId: string): Promise<
  | (LearningSession & {
      utterances: Utterance[];
      learnerUtteranceCount: number;
    })
  | null
> {
  const found = await query<{ id: string }>(
    "SELECT id FROM learning_session WHERE member_id = $1 AND status = 'IN_PROGRESS'",
    [memberId],
  );
  const sessionId = found.rows[0]?.id;
  if (sessionId === undefined) return null;
  const session = await loadOrThrow(sessionId);
  const { rows: utterances } = await query<Utterance>(
    `SELECT id, speaker, text, spoken_at AS "spokenAt" FROM utterance
     WHERE session_id = $1 ORDER BY spoken_at, id`,
    [sessionId],
  );
  return {
    ...session,
    utterances,
    learnerUtteranceCount: utterances.filter((u) => u.speaker === 'LEARNER')
      .length,
  };
}

export async function createUtterance(input: {
  memberId: string;
  sessionId: string;
  text: string;
  now: Date;
  reqId: string;
  startMs: number;
}): Promise<{
  learnerUtterance: Utterance;
  partnerUtterance: Utterance;
  learnerUtteranceCount: number;
}> {
  // FOR SHARE: 종료 트랜잭션과 겹쳐도 COMPLETED 세션에 발화가 붙지 않게 한다 (BR-13)
  const { rows } = await query<Utterance>(
    `INSERT INTO utterance (session_id, speaker, text, spoken_at)
     SELECT s.id, 'LEARNER', $3::text, $4::timestamptz FROM learning_session s
     WHERE s.id = $1 AND s.member_id = $2 AND s.status = 'IN_PROGRESS' FOR SHARE OF s
     RETURNING id, speaker, text, spoken_at AS "spokenAt"`,
    [input.sessionId, input.memberId, input.text, input.now],
  );
  const learnerUtterance = rows[0];
  if (!learnerUtterance) {
    const found = await query<{ status: SessionStatus }>(
      'SELECT status FROM learning_session WHERE id = $1 AND member_id = $2',
      [input.sessionId, input.memberId],
    );
    throw new AppError(
      found.rows[0]?.status === 'COMPLETED'
        ? 'SESSION_NOT_IN_PROGRESS'
        : 'NOT_FOUND',
    );
  }

  const partnerUtterance = await addPartnerReply(input);
  return {
    learnerUtterance,
    partnerUtterance,
    learnerUtteranceCount: await countLearnerUtterances(input.sessionId),
  };
}

/** 지금까지의 대화로 대화 상대 응답(또는 통화 시작 인사)을 만들어 PARTNER 발화로 저장한다. */
async function addPartnerReply(input: {
  memberId: string;
  sessionId: string;
  now: Date;
  reqId: string;
  startMs: number;
  greeting?: boolean;
}): Promise<Utterance> {
  // Claude 호출은 트랜잭션·커넥션 점유 없이 한다 (DA-07)
  const session = await loadOrThrow(input.sessionId);
  const { rows: utterances } = await query<{ speaker: Speaker; text: string }>(
    'SELECT speaker, text FROM utterance WHERE session_id = $1 ORDER BY spoken_at, id',
    [input.sessionId],
  );
  // 성공·실패 모두 partner_reply 1줄 (FR-15). 발화 텍스트는 넣지 않는다.
  const claudeStart = performance.now();
  let partnerText = '';
  let error: unknown;
  try {
    const reply = await generatePartnerReply({
      targetLanguage: session.targetLanguage,
      difficultyLevel: session.difficultyLevel,
      themeName: session.theme.name,
      recentUtterances: utterances,
      greeting: input.greeting,
    });
    // DB CHECK(500자) 위반으로 500이 나지 않게 코드 포인트 기준으로 자른다
    partnerText = [...reply.trim()]
      .slice(0, UTTERANCE_TEXT_MAX_LENGTH)
      .join('')
      .trim();
  } catch (e) {
    error = e;
  }
  const end = performance.now();
  const ok = partnerText !== '';
  log(ok ? 'info' : 'warn', 'partner_reply', {
    reqId: input.reqId,
    memberId: input.memberId,
    sessionId: input.sessionId,
    durationMs: Math.round(end - input.startMs),
    claudeMs: Math.round(end - claudeStart),
    ok,
  });
  if (!ok) throw new AppError('PARTNER_REPLY_FAILED', { cause: error });

  const partner = await query<Utterance>(
    `INSERT INTO utterance (session_id, speaker, text, spoken_at)
     SELECT s.id, 'PARTNER', $3::text, $4::timestamptz FROM learning_session s
     WHERE s.id = $1 AND s.member_id = $2 AND s.status = 'IN_PROGRESS' FOR SHARE OF s
     RETURNING id, speaker, text, spoken_at AS "spokenAt"`,
    [input.sessionId, input.memberId, partnerText, input.now],
  );
  const partnerUtterance = partner.rows[0];
  // 응답을 기다리는 사이 세션이 종료됐다
  if (!partnerUtterance) throw new AppError('SESSION_NOT_IN_PROGRESS');
  return partnerUtterance;
}

/** 통화 시작 시 대화 상대가 먼저 인사한다. 본인의 IN_PROGRESS 세션만. */
export async function createGreeting(input: {
  memberId: string;
  sessionId: string;
  now: Date;
  reqId: string;
  startMs: number;
}): Promise<{ partnerUtterance: Utterance }> {
  const found = await query<{ status: SessionStatus }>(
    'SELECT status FROM learning_session WHERE id = $1 AND member_id = $2',
    [input.sessionId, input.memberId],
  );
  const status = found.rows[0]?.status;
  if (status === undefined) throw new AppError('NOT_FOUND');
  if (status !== 'IN_PROGRESS') throw new AppError('SESSION_NOT_IN_PROGRESS');
  return {
    partnerUtterance: await addPartnerReply({ ...input, greeting: true }),
  };
}
