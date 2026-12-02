import { Router } from 'express';
import { normalizeNickname } from '../../domain/rules.ts';
import { currentMember, requireLogin } from '../../http/auth.ts';
import { AppError } from '../../http/errors.ts';
import { getStampSummary, updateNickname } from './service.ts';

export const meRouter = Router();

// 본문의 id·memberId는 읽지 않는다: 대상은 항상 세션의 본인 (SC-18 #3)
meRouter.patch('/api/me/nickname', requireLogin, async (req, res) => {
  const body = req.body ?? {};
  const nickname =
    typeof body.nickname === 'string' ? normalizeNickname(body.nickname) : null;
  if (nickname === null) throw new AppError('VALIDATION_ERROR');
  res.json(await updateNickname(currentMember(res).id, nickname));
});

meRouter.get('/api/me/stamps', requireLogin, async (_req, res) => {
  res.json(await getStampSummary(currentMember(res).id, new Date()));
});
