import type { RequestHandler } from 'express';
import { config } from '../config.ts';
import { AppError } from './errors.ts';

// 패턴의 ^…$ 검증과 production 금지는 config.ts가 한다
export function createOriginCheck(
  origins: string[],
  pattern: string | null,
): (origin: string) => boolean {
  const set = new Set(origins);
  const re = pattern ? new RegExp(pattern) : null;
  return (origin) => set.has(origin) || (re ? re.test(origin) : false);
}

export const isAllowedOrigin = createOriginCheck(
  config.corsOrigins,
  config.corsOriginPattern,
);

export const cors: RequestHandler = (req, res, next) => {
  const origin = req.headers.origin;
  if (origin !== undefined && isAllowedOrigin(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Access-Control-Allow-Credentials', 'true');
    res.vary('Origin');
  }
  if (req.method === 'OPTIONS') {
    res.set('Access-Control-Allow-Methods', 'GET, POST, PATCH');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    res.set('Access-Control-Max-Age', '600');
    res.status(204).end();
    return;
  }
  next();
};

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// req.is()는 본문 없는 POST에서 null을 주므로 헤더를 직접 본다
export const csrfGuard: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }
  const origin = req.headers.origin;
  if (origin === undefined || !isAllowedOrigin(origin)) {
    next(new AppError('ORIGIN_NOT_ALLOWED'));
    return;
  }
  const mediaType = (req.headers['content-type'] ?? '')
    .split(';')[0]
    ?.trim()
    .toLowerCase();
  if (mediaType !== 'application/json') {
    next(new AppError('VALIDATION_ERROR'));
    return;
  }
  next();
};
