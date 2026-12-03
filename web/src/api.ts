import { API_BASE_URL } from './config';
import type {
  DifficultyLevel,
  MemberRole,
  MemberStatus,
  SessionStatus,
  Speaker,
  TargetLanguage,
  ThemeType,
} from './domain';

export type Id = string;
export type Member = {
  id: Id;
  loginId: string;
  nickname: string;
  role: MemberRole;
  status: MemberStatus;
};
export type AdminMember = Omit<Member, 'role'> & { signedUpAt: string };
export type StampSummary = { hasStampToday: boolean; streak: number };
export type Theme = { id: Id; name: string; type: ThemeType };
export type LearningSession = {
  id: Id;
  targetLanguage: TargetLanguage;
  difficultyLevel: DifficultyLevel;
  theme: Theme;
  status: SessionStatus;
  startedAt: string;
  endedAt: string | null;
};
export type Utterance = {
  id: Id;
  speaker: Speaker;
  text: string;
  spokenAt: string;
};
export type CurrentSession = LearningSession & {
  utterances: Utterance[];
  learnerUtteranceCount: number;
};
export type Correction = {
  id: Id;
  utteranceId: Id;
  originalText: string;
  correctedText: string;
};
export type LearningReport = {
  id: Id;
  sessionId: Id;
  createdAt: string;
  corrections: Correction[];
};
export type EndSessionResponse = {
  learningSession: LearningSession;
  report: LearningReport;
  isStampAwarded: boolean;
  hasStampToday: boolean;
  streak: number;
};
export type SessionReportResponse = {
  learningSession: LearningSession;
  report: LearningReport;
};
export type SignupRequest = {
  loginId: string;
  password: string;
  nickname: string;
  isConsentAgreed: true;
};
export type StartSessionRequest = {
  targetLanguage: TargetLanguage;
  difficultyLevel: DifficultyLevel;
} & ({ themeId: Id } | { customThemeName: string });

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

// 이 요청들의 401은 "로그인 안 됨/실패"라는 정상 결과라 화면 이동 없이 호출자가 처리한다.
const NO_REDIRECT_ON_401 = ['/api/me', '/api/auth/login'];

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      credentials: 'include',
      // 서버 CSRF 검사는 GET 외 모든 요청에 JSON Content-Type을 요구한다 (원칙 5.10)
      headers:
        method === 'GET' ? undefined : { 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', '네트워크 연결을 확인해 주세요.');
  }
  if (!res.ok) {
    const e = (await res.json().catch(() => null))?.error;
    if (res.status === 401 && !NO_REDIRECT_ON_401.includes(path)) {
      if (window.location.pathname !== '/login')
        window.location.assign('/login');
    }
    throw new ApiError(
      res.status,
      typeof e?.code === 'string' ? e.code : 'UNKNOWN',
      typeof e?.message === 'string'
        ? e.message
        : '잠시 후 다시 시도해 주세요.',
    );
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export const signup = (b: SignupRequest) =>
  request<Member>('POST', '/api/auth/signup', b);
export const login = (loginId: string, password: string) =>
  request<Member>('POST', '/api/auth/login', { loginId, password });
export const logout = () => request<void>('POST', '/api/auth/logout');
export const getMe = () => request<Member>('GET', '/api/me');
export const updateNickname = (nickname: string) =>
  request<Member>('PATCH', '/api/me/nickname', { nickname });
export const getStamps = () => request<StampSummary>('GET', '/api/me/stamps');
export const listPendingMembers = () =>
  request<{ members: AdminMember[] }>(
    'GET',
    '/api/admin/members?status=PENDING',
  );
export const approveMember = (id: Id) =>
  request<AdminMember>('POST', `/api/admin/members/${id}/approve`);
export const rejectMember = (id: Id) =>
  request<AdminMember>('POST', `/api/admin/members/${id}/reject`);
export const listThemes = () =>
  request<{ themes: Theme[] }>('GET', '/api/themes');
export const startSession = (b: StartSessionRequest) =>
  request<LearningSession>('POST', '/api/sessions', b);
export const getCurrentSession = () =>
  request<{ learningSession: CurrentSession | null }>(
    'GET',
    '/api/sessions/current',
  );
/** 대화 상대 응답을 Google 고품질 음성(MP3 base64)으로 받는다. 키가 없으면 503. */
export const synthesizeSpeech = (
  text: string,
  language: TargetLanguage,
  voice: string,
) => request<{ audio: string }>('POST', '/api/tts', { text, language, voice });
/** 통화 시작: 대화 상대가 먼저 인사한다(PARTNER 발화로 저장). */
export const greetPartner = (sessionId: Id) =>
  request<{ partnerUtterance: Utterance }>(
    'POST',
    `/api/sessions/${sessionId}/greeting`,
  );
export const sendUtterance = (sessionId: Id, text: string) =>
  request<{
    learnerUtterance: Utterance;
    partnerUtterance: Utterance;
    learnerUtteranceCount: number;
  }>('POST', `/api/sessions/${sessionId}/utterances`, { text });
export const endSession = (sessionId: Id) =>
  request<EndSessionResponse>('POST', `/api/sessions/${sessionId}/end`);
export const getReport = (sessionId: Id) =>
  request<SessionReportResponse>('GET', `/api/sessions/${sessionId}/report`);
