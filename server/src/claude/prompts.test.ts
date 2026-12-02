import { describe, expect, it } from 'vitest';
import { DIFFICULTY_LEVELS } from '../domain/enums.ts';
import {
  buildCorrectionsPrompt,
  buildPartnerSystemPrompt,
  DIFFICULTY_GUIDES,
} from './prompts.ts';

describe('BE-09 DIFFICULTY_GUIDES (AC-06-4, RK-06, BR-18)', () => {
  it('BR-18 7단계 모두에 지침이 있다', () => {
    expect(Object.keys(DIFFICULTY_GUIDES).sort()).toEqual(
      [...DIFFICULTY_LEVELS].sort(),
    );
    for (const level of DIFFICULTY_LEVELS) {
      expect(DIFFICULTY_GUIDES[level].trim()).not.toBe('');
    }
  });

  it('AC-06-4 / RK-06: 7단계 지침이 모두 다르다', () => {
    expect(new Set(Object.values(DIFFICULTY_GUIDES)).size).toBe(7);
  });
});

describe('BE-09 buildPartnerSystemPrompt (AC-06-4)', () => {
  const base: Parameters<typeof buildPartnerSystemPrompt>[0] = {
    targetLanguage: 'EN',
    difficultyLevel: 'KINDERGARTEN',
    themeName: '여행',
  };

  it('AC-06-4: 언어 이름(EN=English, JA=Japanese)이 들어간다', () => {
    expect(buildPartnerSystemPrompt(base)).toContain('English');
    expect(
      buildPartnerSystemPrompt({ ...base, targetLanguage: 'JA' }),
    ).toContain('Japanese');
  });

  it('AC-06-4: 테마 이름이 들어간다', () => {
    expect(
      buildPartnerSystemPrompt({ ...base, themeName: '축구 이야기' }),
    ).toContain('축구 이야기');
  });

  it.each(DIFFICULTY_LEVELS)('AC-06-4: %s 난이도 지침이 들어간다', (level) => {
    expect(
      buildPartnerSystemPrompt({ ...base, difficultyLevel: level }),
    ).toContain(DIFFICULTY_GUIDES[level]);
  });

  it('RK-06: 난이도만 바꿔도 프롬프트가 7가지로 달라진다', () => {
    const prompts = DIFFICULTY_LEVELS.map((difficultyLevel) =>
      buildPartnerSystemPrompt({ ...base, difficultyLevel }),
    );
    expect(new Set(prompts).size).toBe(7);
  });
});

describe('BE-09 buildCorrectionsPrompt (BR-15, RK-07)', () => {
  const input: Parameters<typeof buildCorrectionsPrompt>[0] = {
    targetLanguage: 'JA',
    difficultyLevel: 'ADULT_BEGINNER',
    learnerUtterances: [
      { id: '11', text: 'わたしは学校に行きます昨日。' },
      { id: '13', text: 'すしが好きです。' },
    ],
  };

  it('system·user 문자열을 돌려준다', () => {
    const { system, user } = buildCorrectionsPrompt(input);
    expect(typeof system).toBe('string');
    expect(typeof user).toBe('string');
    expect(system.trim()).not.toBe('');
    expect(user.trim()).not.toBe('');
  });

  it('BR-15: 학습자 발화의 id와 텍스트가 모두 들어간다', () => {
    const { system, user } = buildCorrectionsPrompt(input);
    const all = `${system}\n${user}`;
    for (const u of input.learnerUtterances) {
      expect(all).toContain(u.id);
      expect(all).toContain(u.text);
    }
  });

  it('RK-07: corrections JSON 형식(utteranceId, originalText, correctedText)을 요구한다', () => {
    const { system, user } = buildCorrectionsPrompt(input);
    const all = `${system}\n${user}`;
    for (const key of [
      'corrections',
      'utteranceId',
      'originalText',
      'correctedText',
    ]) {
      expect(all).toContain(key);
    }
  });

  it('대상 언어 이름이 들어간다 (JA=Japanese, EN=English)', () => {
    const ja = buildCorrectionsPrompt(input);
    expect(`${ja.system}\n${ja.user}`).toContain('Japanese');
    const en = buildCorrectionsPrompt({ ...input, targetLanguage: 'EN' });
    expect(`${en.system}\n${en.user}`).toContain('English');
  });
});
