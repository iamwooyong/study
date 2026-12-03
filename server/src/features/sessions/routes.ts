import { type Request, Router } from 'express';
import {
  DIFFICULTY_LEVELS,
  isOneOf,
  TARGET_LANGUAGES,
} from '../../domain/enums.ts';
import {
  normalizeCustomThemeName,
  UTTERANCE_TEXT_MAX_LENGTH,
} from '../../domain/rules.ts';
import { currentMember, requireRole } from '../../http/auth.ts';
import { AppError, ID_PATTERN, parseIdParam } from '../../http/errors.ts';
import { endLearningSession, getLearningReport } from './end.ts';
import {
  createGreeting,
  createUtterance,
  getCurrentLearningSession,
  startLearningSession,
} from './service.ts';

export const sessionsRouter = Router();

sessionsRouter.post(
  '/api/sessions',
  ...requireRole('LEARNER'),
  async (req, res) => {
    const body = req.body ?? {};
    const { targetLanguage, difficultyLevel, themeId, customThemeName } = body;
    if (
      !isOneOf(TARGET_LANGUAGES, targetLanguage) ||
      !isOneOf(DIFFICULTY_LEVELS, difficultyLevel) ||
      (themeId === undefined) === (customThemeName === undefined)
    ) {
      throw new AppError('VALIDATION_ERROR');
    }
    let theme: { themeId: string } | { customThemeName: string } | null = null;
    if (typeof themeId === 'string' && ID_PATTERN.test(themeId)) {
      theme = { themeId };
    } else if (typeof customThemeName === 'string') {
      const name = normalizeCustomThemeName(customThemeName);
      if (name !== null) theme = { customThemeName: name };
    }
    if (theme === null) throw new AppError('VALIDATION_ERROR');
    const session = await startLearningSession({
      memberId: currentMember(res).id,
      targetLanguage,
      difficultyLevel,
      ...theme,
      now: new Date(),
    });
    res.status(201).json(session);
  },
);

sessionsRouter.get(
  '/api/sessions/current',
  ...requireRole('LEARNER'),
  async (_req, res) => {
    res.json({
      learningSession: await getCurrentLearningSession(currentMember(res).id),
    });
  },
);

sessionsRouter.post(
  '/api/sessions/:id/utterances',
  ...requireRole('LEARNER'),
  async (req: Request<{ id: string }>, res) => {
    const sessionId = parseIdParam(req.params.id);
    const body = req.body ?? {};
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const length = [...text].length;
    if (length < 1 || length > UTTERANCE_TEXT_MAX_LENGTH) {
      throw new AppError('VALIDATION_ERROR');
    }
    const result = await createUtterance({
      memberId: currentMember(res).id,
      sessionId,
      text,
      now: new Date(),
      reqId: res.locals.reqId,
      startMs: res.locals.startMs,
    });
    res.status(201).json(result);
  },
);

sessionsRouter.post(
  '/api/sessions/:id/greeting',
  ...requireRole('LEARNER'),
  async (req: Request<{ id: string }>, res) => {
    const result = await createGreeting({
      memberId: currentMember(res).id,
      sessionId: parseIdParam(req.params.id),
      now: new Date(),
      reqId: res.locals.reqId,
      startMs: res.locals.startMs,
    });
    res.status(201).json(result);
  },
);

sessionsRouter.post(
  '/api/sessions/:id/end',
  ...requireRole('LEARNER'),
  async (req: Request<{ id: string }>, res) => {
    res.json(
      await endLearningSession({
        memberId: currentMember(res).id,
        sessionId: parseIdParam(req.params.id),
        now: new Date(),
        reqId: res.locals.reqId,
      }),
    );
  },
);

sessionsRouter.get(
  '/api/sessions/:id/report',
  ...requireRole('LEARNER'),
  async (req: Request<{ id: string }>, res) => {
    res.json(
      await getLearningReport({
        memberId: currentMember(res).id,
        sessionId: parseIdParam(req.params.id),
      }),
    );
  },
);
