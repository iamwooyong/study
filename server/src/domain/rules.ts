export const NICKNAME_MAX_LENGTH = 12;
export const CUSTOM_THEME_NAME_MAX_LENGTH = 20;
export const UTTERANCE_TEXT_MAX_LENGTH = 500;
export const LOGIN_ID_PATTERN = /^[a-z0-9]{4,20}$/;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;
export const STAMP_MIN_LEARNER_UTTERANCES = 5;

// 코드 포인트 단위로 세어 PG char_length와 맞춘다
function trimWithin(s: string, max: number): string | null {
  const t = s.trim();
  const len = [...t].length;
  return len >= 1 && len <= max ? t : null;
}

export function normalizeNickname(s: string): string | null {
  return trimWithin(s, NICKNAME_MAX_LENGTH);
}

export function normalizeCustomThemeName(s: string): string | null {
  return trimWithin(s, CUSTOM_THEME_NAME_MAX_LENGTH);
}

export function isQualifyingSession(learnerUtteranceCount: number): boolean {
  return learnerUtteranceCount >= STAMP_MIN_LEARNER_UTTERANCES;
}
