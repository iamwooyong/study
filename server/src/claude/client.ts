import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config.ts';
import type {
  DifficultyLevel,
  Speaker,
  TargetLanguage,
} from '../domain/enums.ts';
import { type CorrectionDraft, parseCorrectionsJson } from './parse.ts';
import { buildCorrectionsPrompt, buildPartnerSystemPrompt } from './prompts.ts';

export type { CorrectionDraft } from './parse.ts';

// 이 파일만 SDK를 import한다 (원칙 2.3). 로그는 호출하는 서비스가 남긴다.
const anthropic = new Anthropic({
  apiKey: config.anthropicApiKey,
  timeout: 20_000,
  maxRetries: 1,
});

const RECENT_UTTERANCE_LIMIT = 20;

function joinText(content: Anthropic.ContentBlock[]): string {
  return content
    .map((block) => (block.type === 'text' ? block.text : ''))
    .join('')
    .trim();
}

export async function generatePartnerReply(input: {
  targetLanguage: TargetLanguage;
  difficultyLevel: DifficultyLevel;
  themeName: string;
  recentUtterances: { speaker: Speaker; text: string }[];
}): Promise<string> {
  const messages: Anthropic.MessageParam[] = input.recentUtterances
    .slice(-RECENT_UTTERANCE_LIMIT)
    .map((u) => ({
      role: u.speaker === 'LEARNER' ? 'user' : 'assistant',
      content: u.text,
    }));
  // Messages API는 user 메시지로 시작해야 한다
  while (messages[0]?.role === 'assistant') messages.shift();

  const response = await anthropic.messages.create({
    model: config.claudeModel,
    max_tokens: 300,
    system: buildPartnerSystemPrompt(input),
    messages,
  });
  const text = joinText(response.content);
  if (text === '') throw new Error('Claude returned an empty reply');
  return text;
}

export async function generateCorrections(input: {
  targetLanguage: TargetLanguage;
  difficultyLevel: DifficultyLevel;
  learnerUtterances: { id: string; text: string }[];
}): Promise<CorrectionDraft[]> {
  const { system, user } = buildCorrectionsPrompt(input);
  const response = await anthropic.messages.create({
    model: config.claudeModel,
    max_tokens: 1500,
    system,
    messages: [{ role: 'user', content: user }],
  });
  return parseCorrectionsJson(joinText(response.content));
}
