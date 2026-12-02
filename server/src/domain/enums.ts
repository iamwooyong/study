export const MEMBER_ROLES = ['ADMIN', 'LEARNER'] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

export const MEMBER_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const TARGET_LANGUAGES = ['EN', 'JA'] as const;
export type TargetLanguage = (typeof TARGET_LANGUAGES)[number];

export const DIFFICULTY_LEVELS = [
  'KINDERGARTEN',
  'ELEMENTARY_LOWER',
  'ELEMENTARY_UPPER',
  'MIDDLE_SCHOOL',
  'HIGH_SCHOOL',
  'ADULT_BEGINNER',
  'ADULT_ADVANCED',
] as const;
export type DifficultyLevel = (typeof DIFFICULTY_LEVELS)[number];

export const THEME_TYPES = ['PRESET', 'CUSTOM'] as const;
export type ThemeType = (typeof THEME_TYPES)[number];

export const SESSION_STATUSES = ['IN_PROGRESS', 'COMPLETED'] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const SPEAKERS = ['LEARNER', 'PARTNER'] as const;
export type Speaker = (typeof SPEAKERS)[number];

export function isOneOf<T extends readonly string[]>(
  values: T,
  v: unknown,
): v is T[number] {
  return typeof v === 'string' && values.includes(v);
}
