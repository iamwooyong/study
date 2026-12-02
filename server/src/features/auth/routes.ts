import { Router } from 'express';
import {
  LOGIN_ID_PATTERN,
  normalizeNickname,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../../domain/rules.ts';
import {
  clearSidCookie,
  currentMember,
  readSid,
  requireLogin,
  setSidCookie,
} from '../../http/auth.ts';
import { AppError } from '../../http/errors.ts';
import { logInMember, logOutMember, signUpMember } from './service.ts';

export const authRouter = Router();

authRouter.post('/api/auth/signup', async (req, res) => {
  const body = req.body ?? {};
  const { loginId, password, isConsentAgreed } = body;
  const nickname =
    typeof body.nickname === 'string' ? normalizeNickname(body.nickname) : null;
  if (
    typeof loginId !== 'string' ||
    !LOGIN_ID_PATTERN.test(loginId) ||
    typeof password !== 'string' ||
    [...password].length < PASSWORD_MIN_LENGTH ||
    [...password].length > PASSWORD_MAX_LENGTH ||
    nickname === null ||
    isConsentAgreed !== true
  ) {
    throw new AppError('VALIDATION_ERROR');
  }
  const member = await signUpMember({
    loginId,
    password,
    nickname,
    now: new Date(),
  });
  res.status(201).json(member);
});

authRouter.post('/api/auth/login', async (req, res) => {
  const { loginId, password } = req.body ?? {};
  if (typeof loginId !== 'string' || typeof password !== 'string') {
    throw new AppError('VALIDATION_ERROR');
  }
  const { member, token } = await logInMember({
    loginId,
    password,
    now: new Date(),
  });
  setSidCookie(res, token);
  res.json(member);
});

authRouter.post('/api/auth/logout', requireLogin, async (req, res) => {
  const token = readSid(req);
  if (token) await logOutMember(token);
  clearSidCookie(res);
  res.status(204).end();
});

authRouter.get('/api/me', requireLogin, (_req, res) => {
  res.json(currentMember(res));
});
