import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  DIFFICULTY_LEVELS,
  isOneOf,
  MEMBER_ROLES,
  MEMBER_STATUSES,
  SESSION_STATUSES,
  SPEAKERS,
  TARGET_LANGUAGES,
  THEME_TYPES,
} from './enums.ts';
import {
  CUSTOM_THEME_NAME_MAX_LENGTH,
  isQualifyingSession,
  LOGIN_ID_PATTERN,
  NICKNAME_MAX_LENGTH,
  normalizeCustomThemeName,
  normalizeNickname,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  STAMP_MIN_LEARNER_UTTERANCES,
  UTTERANCE_TEXT_MAX_LENGTH,
} from './rules.ts';

describe('BE-03 닉네임 normalizeNickname (BR-16, 도메인 6.1)', () => {
  it('BR-16 공백만("  ")은 거부(null)', () => {
    expect(normalizeNickname('  ')).toBeNull();
    expect(normalizeNickname('')).toBeNull();
    expect(normalizeNickname('\t\n ')).toBeNull();
  });

  it('BR-16 13자는 거부, 12자는 통과', () => {
    expect(normalizeNickname('가'.repeat(13))).toBeNull();
    expect(normalizeNickname('가'.repeat(12))).toBe('가'.repeat(12));
  });

  it('BR-16 앞뒤 공백을 자른다: " 하윤 " → "하윤", 자른 뒤 12자면 통과', () => {
    expect(normalizeNickname(' 하윤 ')).toBe('하윤');
    expect(normalizeNickname(`  ${'a'.repeat(12)}  `)).toBe('a'.repeat(12));
  });

  it('BR-16 이모지 1개는 1자로 센다 (12개 통과, 13개 거부)', () => {
    expect(normalizeNickname('😀'.repeat(12))).toBe('😀'.repeat(12));
    expect(normalizeNickname('😀'.repeat(13))).toBeNull();
  });
});

describe('BE-03 직접 입력 테마 normalizeCustomThemeName (BR-17, 도메인 6.1)', () => {
  it('BR-17 " 축구 " → "축구"', () => {
    expect(normalizeCustomThemeName(' 축구 ')).toBe('축구');
  });

  it('BR-17 21자는 거부, 20자는 통과', () => {
    expect(normalizeCustomThemeName('가'.repeat(21))).toBeNull();
    expect(normalizeCustomThemeName('가'.repeat(20))).toBe('가'.repeat(20));
  });

  it('BR-17 공백만이면 거부', () => {
    expect(normalizeCustomThemeName('   ')).toBeNull();
    expect(normalizeCustomThemeName('')).toBeNull();
  });

  it('BR-17 이모지 1개는 1자로 센다', () => {
    expect(normalizeCustomThemeName('⚽'.repeat(20))).toBe('⚽'.repeat(20));
    expect(normalizeCustomThemeName('🏀'.repeat(21))).toBeNull();
  });
});

describe('BE-03 인정 세션 isQualifyingSession (BR-10, A-11)', () => {
  it('BR-10 LEARNER 발화 4개는 인정 아님, 5개는 인정 (도메인 6.1 첫 번째 예시)', () => {
    expect(isQualifyingSession(4)).toBe(false);
    expect(isQualifyingSession(5)).toBe(true);
  });

  it('A-11 기준 상수는 5이고 그 이상은 모두 인정, 0은 아님', () => {
    expect(STAMP_MIN_LEARNER_UTTERANCES).toBe(5);
    expect(isQualifyingSession(0)).toBe(false);
    expect(isQualifyingSession(100)).toBe(true);
  });
});

describe('BE-03 입력 규칙 상수 (A-11, A-13, DA-03)', () => {
  it('A-13 / DA-03 길이 상수', () => {
    expect(NICKNAME_MAX_LENGTH).toBe(12);
    expect(CUSTOM_THEME_NAME_MAX_LENGTH).toBe(20);
    expect(UTTERANCE_TEXT_MAX_LENGTH).toBe(500);
    expect(PASSWORD_MIN_LENGTH).toBe(8);
    expect(PASSWORD_MAX_LENGTH).toBe(72);
  });

  it.each([
    ['abcd', true],
    ['a1b2c3d4e5f6g7h8i9j0', true],
    ['abc', false],
    ['a'.repeat(21), false],
    ['Abcd', false],
    ['ab_cd', false],
    ['한글아이디', false],
  ])('LOGIN_ID_PATTERN %j → %s (4~20자 영문 소문자·숫자)', (id, ok) => {
    expect(LOGIN_ID_PATTERN.test(id)).toBe(ok);
  });
});

describe('BE-03 enum (원칙 3.6, DA-03)', () => {
  it('DIFFICULTY_LEVELS는 7단계', () => {
    expect(DIFFICULTY_LEVELS).toHaveLength(7);
    expect([...DIFFICULTY_LEVELS].sort()).toEqual(
      [
        'KINDERGARTEN',
        'ELEMENTARY_LOWER',
        'ELEMENTARY_UPPER',
        'MIDDLE_SCHOOL',
        'HIGH_SCHOOL',
        'ADULT_BEGINNER',
        'ADULT_ADVANCED',
      ].sort(),
    );
  });

  it('7개 enum 값', () => {
    expect([...MEMBER_ROLES].sort()).toEqual(['ADMIN', 'LEARNER']);
    expect([...MEMBER_STATUSES].sort()).toEqual([
      'APPROVED',
      'PENDING',
      'REJECTED',
    ]);
    expect([...TARGET_LANGUAGES].sort()).toEqual(['EN', 'JA']);
    expect([...THEME_TYPES].sort()).toEqual(['CUSTOM', 'PRESET']);
    expect([...SESSION_STATUSES].sort()).toEqual(['COMPLETED', 'IN_PROGRESS']);
    expect([...SPEAKERS].sort()).toEqual(['LEARNER', 'PARTNER']);
  });

  it('isOneOf는 목록 안의 문자열만 참', () => {
    expect(isOneOf(TARGET_LANGUAGES, 'EN')).toBe(true);
    expect(isOneOf(TARGET_LANGUAGES, 'ZH')).toBe(false);
    expect(isOneOf(TARGET_LANGUAGES, 'en')).toBe(false);
    expect(isOneOf(TARGET_LANGUAGES, undefined)).toBe(false);
    expect(isOneOf(TARGET_LANGUAGES, 1)).toBe(false);
    expect(isOneOf(DIFFICULTY_LEVELS, DIFFICULTY_LEVELS[0])).toBe(true);
    expect(isOneOf(DIFFICULTY_LEVELS, 'UNIVERSITY')).toBe(false);
  });
});

describe('BE-03 domain/ 순수성 (원칙 4.2)', () => {
  it('domain/은 pg·express·claude/를 import하지 않고 Date.now()·new Date()를 쓰지 않는다', () => {
    const dir = new URL('./', import.meta.url);
    const files = readdirSync(dir).filter(
      (f) => f.endsWith('.ts') && !f.endsWith('.test.ts'),
    );
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const src = readFileSync(new URL(f, dir), 'utf8');
      expect(src, f).not.toMatch(/from '(pg|express)'|claude\//);
      expect(src, f).not.toMatch(/Date\.now\(|new Date\(\)/);
    }
  });
});
