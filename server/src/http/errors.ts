import type { ErrorRequestHandler, RequestHandler } from 'express';
import { log } from '../log.ts';

export const ERROR_STATUS = {
  VALIDATION_ERROR: 400,
  INVALID_CREDENTIALS: 401,
  UNAUTHENTICATED: 401,
  MEMBER_PENDING: 403,
  MEMBER_REJECTED: 403,
  FORBIDDEN: 403,
  ORIGIN_NOT_ALLOWED: 403,
  NOT_FOUND: 404,
  LOGIN_ID_TAKEN: 409,
  MEMBER_NOT_PENDING: 409,
  SESSION_ALREADY_IN_PROGRESS: 409,
  SESSION_NOT_IN_PROGRESS: 409,
  PARTNER_REPLY_FAILED: 502,
  TTS_FAILED: 502,
  TTS_UNAVAILABLE: 503,
  INTERNAL_ERROR: 500,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION_ERROR: '입력값을 확인해 주세요.',
  INVALID_CREDENTIALS: '아이디 또는 비밀번호가 맞지 않아요.',
  UNAUTHENTICATED: '로그인이 필요해요.',
  MEMBER_PENDING: '승인 대기 중이에요.',
  MEMBER_REJECTED: '가입이 거절됐어요.',
  FORBIDDEN: '권한이 없어요.',
  ORIGIN_NOT_ALLOWED: '허용되지 않은 출처예요.',
  NOT_FOUND: '찾을 수 없어요.',
  LOGIN_ID_TAKEN: '이미 쓰는 아이디예요.',
  MEMBER_NOT_PENDING: '승인 대기 중인 회원이 아니에요.',
  SESSION_ALREADY_IN_PROGRESS: '진행 중인 학습이 있어요.',
  SESSION_NOT_IN_PROGRESS: '이미 끝난 학습이에요.',
  PARTNER_REPLY_FAILED: '응답을 받지 못했어요. 다시 말해 주세요.',
  TTS_FAILED: '음성을 만들지 못했어요.',
  TTS_UNAVAILABLE: '고품질 음성을 쓸 수 없어요.',
  INTERNAL_ERROR: '잠시 후 다시 시도해 주세요.',
};

export class AppError extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, options?: { cause?: unknown }) {
    super(code, options);
    this.name = 'AppError';
    this.code = code;
  }
}

// 나머지 유니크 제약은 서비스가 ON CONFLICT 등으로 막으므로 여기 오면 500
export const UNIQUE_VIOLATION_CODES: Record<string, ErrorCode> = {
  member_login_id_key: 'LOGIN_ID_TAKEN',
  learning_session_one_in_progress_per_member: 'SESSION_ALREADY_IN_PROGRESS',
};

export const ID_PATTERN = /^[0-9]{1,18}$/;

// 형식이 틀린 id를 DB로 보내면 22P02/22003으로 500이 되므로 404로 통일
export function parseIdParam(raw: string): string {
  if (!ID_PATTERN.test(raw)) throw new AppError('NOT_FOUND');
  return raw;
}

function sendError(
  res: Parameters<RequestHandler>[1],
  code: ErrorCode,
  status: number = ERROR_STATUS[code],
): void {
  res.status(status).json({ error: { code, message: ERROR_MESSAGES[code] } });
}

export const notFoundHandler: RequestHandler = (_req, res) => {
  sendError(res, 'NOT_FOUND');
};

type ErrorLike = {
  name?: unknown;
  code?: unknown;
  constraint?: unknown;
  type?: unknown;
  status?: unknown;
  message?: unknown;
  stack?: unknown;
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err instanceof AppError) {
    sendError(res, err.code);
    return;
  }
  const e: ErrorLike = typeof err === 'object' && err !== null ? err : {};
  if (
    e.code === '23505' &&
    typeof e.constraint === 'string' &&
    Object.hasOwn(UNIQUE_VIOLATION_CODES, e.constraint)
  ) {
    const code = UNIQUE_VIOLATION_CODES[e.constraint];
    if (code) {
      sendError(res, code);
      return;
    }
  }
  // body-parser 오류: 400(파싱 실패) 또는 413(16kb 초과)
  if (
    typeof e.type === 'string' &&
    e.type.startsWith('entity.') &&
    typeof e.status === 'number'
  ) {
    sendError(res, 'VALIDATION_ERROR', e.status);
    return;
  }
  // pg 오류의 detail은 행 값을 담으므로 기록하지 않는다
  log('error', 'unhandled_error', {
    reqId: res.locals.reqId,
    name: e.name,
    code: e.code,
    message: e.message ?? String(err),
    stack: e.stack,
  });
  sendError(res, 'INTERNAL_ERROR');
};
