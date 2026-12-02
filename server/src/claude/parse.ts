import type { Speaker } from '../domain/enums.ts';

export type CorrectionDraft = {
  utteranceId: string;
  originalText: string;
  correctedText: string;
};

const isNonEmptyString = (v: unknown): v is string =>
  typeof v === 'string' && v.trim() !== '';

// 파싱 실패나 형식이 깨진 항목은 버린다 (RK-07)
export function parseCorrectionsJson(text: string): CorrectionDraft[] {
  const unfenced = text.replace(/```(?:json)?/gi, '');
  const start = unfenced.search(/[{[]/);
  const end = Math.max(unfenced.lastIndexOf('}'), unfenced.lastIndexOf(']'));
  if (start === -1 || end < start) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(unfenced.slice(start, end + 1));
  } catch {
    return [];
  }
  const items: unknown = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' && parsed !== null && 'corrections' in parsed
      ? parsed.corrections
      : [];
  if (!Array.isArray(items)) return [];

  const drafts: CorrectionDraft[] = [];
  for (const item of items) {
    if (typeof item !== 'object' || item === null) continue;
    const { utteranceId, originalText, correctedText } = item as Record<
      string,
      unknown
    >;
    const id =
      typeof utteranceId === 'string'
        ? utteranceId
        : Number.isInteger(utteranceId)
          ? String(utteranceId)
          : null;
    if (
      id === null ||
      id === '' ||
      !isNonEmptyString(originalText) ||
      !isNonEmptyString(correctedText)
    ) {
      continue;
    }
    drafts.push({ utteranceId: id, originalText, correctedText });
  }
  return drafts;
}

// 세션에 없는 발화나 PARTNER 발화를 가리키는 교정은 버린다 (BR-15)
export function filterCorrections(
  drafts: CorrectionDraft[],
  sessionUtterances: { id: string; speaker: Speaker }[],
): CorrectionDraft[] {
  const learnerIds = new Set(
    sessionUtterances.filter((u) => u.speaker === 'LEARNER').map((u) => u.id),
  );
  return drafts.filter((d) => learnerIds.has(d.utteranceId));
}
