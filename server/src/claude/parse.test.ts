import { describe, expect, it } from 'vitest';
import {
  type CorrectionDraft,
  filterCorrections,
  parseCorrectionsJson,
} from './parse.ts';

// 파서는 모킹하지 않고 실제 문자열을 넣는다 (원칙 4.5, RK-07)
const ITEM = {
  utteranceId: '3',
  originalText: 'I go to school yesterday.',
  correctedText: 'I went to school yesterday.',
};
const WRAPPED = JSON.stringify({ corrections: [ITEM] });

describe('BE-09 parseCorrectionsJson (RK-07, BR-15)', () => {
  it('정상: {"corrections":[...]} → 교정 목록', () => {
    expect(parseCorrectionsJson(WRAPPED)).toEqual([ITEM]);
  });

  it('정상: 최상위 배열도 받는다', () => {
    expect(parseCorrectionsJson(JSON.stringify([ITEM]))).toEqual([ITEM]);
  });

  it('정상: 고칠 게 없으면 빈 배열 {"corrections":[]} → []', () => {
    expect(parseCorrectionsJson('{"corrections":[]}')).toEqual([]);
  });

  it('코드펜스(```json)를 벗겨 파싱한다', () => {
    expect(parseCorrectionsJson(`\`\`\`json\n${WRAPPED}\n\`\`\``)).toEqual([
      ITEM,
    ]);
  });

  it('JSON 앞뒤 설명 문장을 잘라 낸다', () => {
    expect(
      parseCorrectionsJson(`Here are the corrections:\n${WRAPPED}\nGood job!`),
    ).toEqual([ITEM]);
  });

  it.each([
    ['잘린 JSON', '{"corrections":[{"utteranceId":"3",'],
    ['JSON이 아닌 문장', 'Sorry, I cannot help with that.'],
    ['빈 문자열', ''],
    ['괄호만 맞는 깨진 JSON', '{corrections: [oops]}'],
  ])('RK-07 잘못된 JSON(%s) → [] (교정 0건으로 처리)', (_label, text) => {
    expect(parseCorrectionsJson(text)).toEqual([]);
  });

  it.each([
    ['corrections가 배열이 아님', '{"corrections":"none"}'],
    ['corrections 키 없음', '{"result":[]}'],
  ])('RK-07 예상 밖 최상위 형태(%s) → []', (_label, text) => {
    expect(parseCorrectionsJson(text)).toEqual([]);
  });

  it('숫자 utteranceId(정수)는 문자열로 바꾼다', () => {
    expect(
      parseCorrectionsJson(
        JSON.stringify({ corrections: [{ ...ITEM, utteranceId: 12 }] }),
      ),
    ).toEqual([{ ...ITEM, utteranceId: '12' }]);
  });

  it('RK-07 형식이 깨진 항목만 버리고 나머지는 남긴다', () => {
    const text = JSON.stringify({
      corrections: [
        null,
        'oops',
        { ...ITEM, utteranceId: 1.5 },
        { ...ITEM, utteranceId: true },
        { ...ITEM, utteranceId: undefined },
        { ...ITEM, originalText: '' },
        { ...ITEM, correctedText: '' },
        { ...ITEM, originalText: 42 },
        { utteranceId: '9', originalText: 'a' },
        ITEM,
      ],
    });
    expect(parseCorrectionsJson(text)).toEqual([ITEM]);
  });
});

describe('BE-09 filterCorrections (BR-15, AC-10-3)', () => {
  const session = [
    { id: '1', speaker: 'LEARNER' as const },
    { id: '2', speaker: 'PARTNER' as const },
    { id: '3', speaker: 'LEARNER' as const },
  ];
  const draft = (utteranceId: string): CorrectionDraft => ({
    ...ITEM,
    utteranceId,
  });

  it('BR-15: 세션의 LEARNER 발화를 가리키는 교정만 남긴다', () => {
    expect(filterCorrections([draft('1'), draft('3')], session)).toEqual([
      draft('1'),
      draft('3'),
    ]);
  });

  it('AC-10-3: 세션에 없는 발화 id는 버린다', () => {
    expect(filterCorrections([draft('99'), draft('3')], session)).toEqual([
      draft('3'),
    ]);
  });

  it('BR-15 / AC-10-3: PARTNER 발화 id는 버린다', () => {
    expect(filterCorrections([draft('2'), draft('1')], session)).toEqual([
      draft('1'),
    ]);
  });

  it('실제 문자열 → 파싱 → 필터 (없는 id·PARTNER id 섞인 Claude 응답)', () => {
    const text = JSON.stringify({
      corrections: [
        draft('1'),
        draft('2'),
        draft('404'),
        { ...ITEM, utteranceId: 3 },
      ],
    });
    expect(filterCorrections(parseCorrectionsJson(text), session)).toEqual([
      draft('1'),
      draft('3'),
    ]);
  });

  it('발화가 없는 세션이면 전부 버린다', () => {
    expect(filterCorrections([draft('1')], [])).toEqual([]);
  });
});
