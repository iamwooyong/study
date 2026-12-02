import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import { log } from '../log.ts';

declare global {
  namespace Express {
    interface Locals {
      reqId: string;
      startMs: number;
    }
  }
}

// 본문·쿠키·쿼리스트링은 기록하지 않는다
export const requestLog: RequestHandler = (req, res, next) => {
  const reqId = randomUUID();
  const startMs = performance.now();
  res.locals.reqId = reqId;
  res.locals.startMs = startMs;
  res.on('finish', () => {
    log('info', 'http_request', {
      reqId,
      method: req.method,
      path: req.route ? req.baseUrl + req.route.path : '(unmatched)',
      status: res.statusCode,
      durationMs: Math.round(performance.now() - startMs),
      memberId: res.locals.member?.id,
    });
  });
  next();
};
