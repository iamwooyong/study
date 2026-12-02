import type { CookieOptions, Request, RequestHandler, Response } from 'express';
import { config } from '../config.ts';
import type { MemberRole } from '../domain/enums.ts';
import {
  AUTH_SESSION_DAYS,
  findAuthMember,
  type Member,
} from '../features/auth/service.ts';
import { AppError } from './errors.ts';

declare global {
  namespace Express {
    interface Locals {
      member?: Member;
    }
  }
}

export const SID_COOKIE = 'sid';

const cookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: config.cookieSecure,
  sameSite: config.cookieSameSite,
  path: '/',
});

// cookie-parser 없이 헤더를 직접 나눈다
export function readSid(req: Request): string | null {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq !== -1 && part.slice(0, eq).trim() === SID_COOKIE) {
      const value = part.slice(eq + 1).trim();
      return value === '' ? null : value;
    }
  }
  return null;
}

export function setSidCookie(res: Response, token: string): void {
  res.cookie(SID_COOKIE, token, {
    ...cookieOptions(),
    maxAge: AUTH_SESSION_DAYS * 24 * 3600 * 1000,
  });
}

export function clearSidCookie(res: Response): void {
  res.clearCookie(SID_COOKIE, cookieOptions());
}

export const requireLogin: RequestHandler = async (req, res, next) => {
  const token = readSid(req);
  const member = token ? await findAuthMember(token, new Date()) : null;
  if (!member) throw new AppError('UNAUTHENTICATED');
  res.locals.member = member;
  next();
};

export function requireRole(role: MemberRole): RequestHandler[] {
  return [
    requireLogin,
    (_req, res, next) => {
      if (currentMember(res).role !== role) throw new AppError('FORBIDDEN');
      next();
    },
  ];
}

export function currentMember(res: Response): Member {
  const member = res.locals.member;
  if (!member) throw new AppError('UNAUTHENTICATED');
  return member;
}
