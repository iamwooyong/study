// 원본: server/src/domain/enums.ts, server/src/domain/rules.ts
export type MemberRole = 'ADMIN' | 'LEARNER';
export type MemberStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type TargetLanguage = 'EN' | 'JA';
export type DifficultyLevel =
  | 'KINDERGARTEN'
  | 'ELEMENTARY_LOWER'
  | 'ELEMENTARY_UPPER'
  | 'MIDDLE_SCHOOL'
  | 'HIGH_SCHOOL'
  | 'ADULT_BEGINNER'
  | 'ADULT_ADVANCED';
export type ThemeType = 'PRESET' | 'CUSTOM';
export type SessionStatus = 'IN_PROGRESS' | 'COMPLETED';
export type Speaker = 'LEARNER' | 'PARTNER';

export const TARGET_LANGUAGES: readonly TargetLanguage[] = ['EN', 'JA'];
export const LANGUAGE_LABELS: Record<TargetLanguage, string> = {
  EN: '영어',
  JA: '일본어',
};

export const DIFFICULTY_LEVELS: readonly DifficultyLevel[] = [
  'KINDERGARTEN',
  'ELEMENTARY_LOWER',
  'ELEMENTARY_UPPER',
  'MIDDLE_SCHOOL',
  'HIGH_SCHOOL',
  'ADULT_BEGINNER',
  'ADULT_ADVANCED',
];
export const DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  KINDERGARTEN: '유치원',
  ELEMENTARY_LOWER: '초등 저학년',
  ELEMENTARY_UPPER: '초등 고학년',
  MIDDLE_SCHOOL: '중학생',
  HIGH_SCHOOL: '고등학생',
  ADULT_BEGINNER: '성인 초급',
  ADULT_ADVANCED: '성인 중·상급',
};

export const NICKNAME_MAX_LENGTH = 12;
export const CUSTOM_THEME_NAME_MAX_LENGTH = 20;
export const UTTERANCE_TEXT_MAX_LENGTH = 500;
export const LOGIN_ID_PATTERN = /^[a-z0-9]{4,20}$/;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;
export const STAMP_MIN_LEARNER_UTTERANCES = 5;
