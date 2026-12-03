import { beforeEach, describe, expect, it, vi } from 'vitest';
import { config } from '../config.ts';
import type { Speaker } from '../domain/enums.ts';
import { generateCorrections, generatePartnerReply } from './client.ts';
import { buildPartnerSystemPrompt } from './prompts.ts';

// 실제 API를 부르지 않도록 SDK만 막는다 (원칙 4.5). 이 파일만 SDK를 모킹한다.
// 생성자 인자는 모듈 로드 때 한 번 기록되므로 vi.fn 대신 배열에 담는다 (테스트 간 mock 초기화와 무관)
const sdk = vi.hoisted(() => ({
  ctorArgs: [] as unknown[],
  create: vi.fn(),
}));
vi.mock('@anthropic-ai/sdk', () => {
  class Anthropic {
    messages = { create: sdk.create };
    constructor(opts: unknown) {
      sdk.ctorArgs.push(opts);
    }
  }
  return { default: Anthropic, Anthropic };
});

type CreateParams = {
  model: string;
  max_tokens: number;
  system?: unknown;
  messages: { role: string; content: unknown }[];
};
const lastParams = (): CreateParams =>
  sdk.create.mock.calls.at(-1)?.[0] as CreateParams;
const textReply = (...texts: string[]) => ({
  content: texts.map((text) => ({ type: 'text', text })),
});

const partnerInput = (recentUtterances: { speaker: Speaker; text: string }[]) =>
  ({
    targetLanguage: 'EN',
    difficultyLevel: 'KINDERGARTEN',
    themeName: '여행',
    recentUtterances,
  }) as const;

beforeEach(() => {
  sdk.create.mockReset().mockResolvedValue(textReply('Nice! Tell me more.'));
});

describe('BE-09 Anthropic 클라이언트 생성 (RK-03, DA-04)', () => {
  it('apiKey는 config, 타임아웃 20초·재시도 1회로 한 번만 만든다', async () => {
    await generatePartnerReply(
      partnerInput([{ speaker: 'LEARNER', text: 'hi' }]),
    );
    await generatePartnerReply(
      partnerInput([{ speaker: 'LEARNER', text: 'hi' }]),
    );
    expect(sdk.ctorArgs).toHaveLength(1);
    expect(sdk.ctorArgs[0]).toEqual(
      expect.objectContaining({
        apiKey: config.anthropicApiKey,
        timeout: 20_000,
        maxRetries: 1,
      }),
    );
  });
});

describe('BE-09 generatePartnerReply (FR-09, AC-09-2)', () => {
  it('model = config.claudeModel, max_tokens 300, 시스템 프롬프트에 언어·테마', async () => {
    await generatePartnerReply(
      partnerInput([{ speaker: 'LEARNER', text: 'hi' }]),
    );
    expect(sdk.create).toHaveBeenCalledTimes(1);
    const p = lastParams();
    expect(p.model).toBe(config.claudeModel);
    expect(p.max_tokens).toBe(300);
    const system = JSON.stringify(p.system);
    expect(system).toContain('English');
    expect(system).toContain('여행');
    expect(p.system).toEqual(
      buildPartnerSystemPrompt({
        targetLanguage: 'EN',
        difficultyLevel: 'KINDERGARTEN',
        themeName: '여행',
      }),
    );
  });

  it('DA-04 / RK-03: 발화 25개 중 최근 20개만 보낸다', async () => {
    const utterances = Array.from({ length: 25 }, (_, i) => ({
      speaker: 'LEARNER' as const,
      text: `u${i}`,
    }));
    await generatePartnerReply(partnerInput(utterances));
    const { messages } = lastParams();
    expect(messages).toHaveLength(20);
    expect(messages[0]).toEqual({ role: 'user', content: 'u5' });
    expect(messages.at(-1)).toEqual({ role: 'user', content: 'u24' });
  });

  it('LEARNER→user, PARTNER→assistant로 바꾸고, 20개로 자른 뒤 맨 앞이 assistant면 통화 시작 표시를 붙인다', async () => {
    // 0:LEARNER, 1:PARTNER, ... → 최근 20개는 5(PARTNER)~24(LEARNER)
    const utterances = Array.from({ length: 25 }, (_, i) => ({
      speaker: (i % 2 === 0 ? 'LEARNER' : 'PARTNER') as Speaker,
      text: `u${i}`,
    }));
    await generatePartnerReply(partnerInput(utterances));
    const { messages } = lastParams();
    expect(messages).toHaveLength(21);
    expect(messages[0]).toEqual({
      role: 'user',
      content: '(The learner started a voice call.)',
    });
    expect(messages[1]).toEqual({ role: 'assistant', content: 'u5' });
    expect(messages[2]).toEqual({ role: 'user', content: 'u6' });
    expect(messages.at(-1)).toEqual({ role: 'user', content: 'u24' });
  });

  it('통화 시작 인사로 시작한 대화는 인사를 남기고 user로 시작한다', async () => {
    await generatePartnerReply(
      partnerInput([
        { speaker: 'PARTNER', text: 'Hello!' },
        { speaker: 'LEARNER', text: 'I like trains.' },
      ]),
    );
    expect(lastParams().messages).toEqual([
      { role: 'user', content: '(The learner started a voice call.)' },
      { role: 'assistant', content: 'Hello!' },
      { role: 'user', content: 'I like trains.' },
    ]);
  });

  it('greeting이면 인사 요청을 마지막 user 메시지로 붙인다 (빈 대화도 user로 시작)', async () => {
    await generatePartnerReply({ ...partnerInput([]), greeting: true });
    expect(lastParams().messages).toEqual([
      {
        role: 'user',
        content:
          '(The learner just started a voice call. Greet them briefly and start the conversation about the topic with one easy question.)',
      },
    ]);
  });

  it('응답 text 블록을 trim해 돌려준다', async () => {
    sdk.create.mockResolvedValue(textReply('  Nice! Tell me more.\n'));
    await expect(
      generatePartnerReply(partnerInput([{ speaker: 'LEARNER', text: 'hi' }])),
    ).resolves.toBe('Nice! Tell me more.');
  });

  it('text가 아닌 블록은 무시하고 text 블록을 합친다', async () => {
    sdk.create.mockResolvedValue({
      content: [
        { type: 'text', text: 'Nice!' },
        { type: 'tool_use', id: 't', name: 'x', input: {} },
        { type: 'text', text: 'Tell me more.' },
      ],
    });
    const reply = await generatePartnerReply(
      partnerInput([{ speaker: 'LEARNER', text: 'hi' }]),
    );
    expect(reply).toContain('Nice!');
    expect(reply).toContain('Tell me more.');
    expect(reply).not.toContain('tool_use');
  });

  it.each([
    ['content 빈 배열', { content: [] }],
    ['공백뿐인 text', textReply('   \n ')],
    [
      'text 블록 없음',
      { content: [{ type: 'tool_use', id: 't', name: 'x', input: {} }] },
    ],
  ])('AC-09-5: 빈 응답(%s)이면 throw한다', async (_label, response) => {
    sdk.create.mockResolvedValue(response);
    await expect(
      generatePartnerReply(partnerInput([{ speaker: 'LEARNER', text: 'hi' }])),
    ).rejects.toThrow();
  });

  it('AC-09-5: SDK 예외를 그대로 전파한다', async () => {
    const err = new Error('overloaded');
    sdk.create.mockRejectedValue(err);
    await expect(
      generatePartnerReply(partnerInput([{ speaker: 'LEARNER', text: 'hi' }])),
    ).rejects.toBe(err);
  });
});

describe('BE-09 generateCorrections (FR-10, RK-07, BR-15)', () => {
  const input: Parameters<typeof generateCorrections>[0] = {
    targetLanguage: 'EN',
    difficultyLevel: 'ADULT_ADVANCED',
    learnerUtterances: [{ id: '7', text: 'I go to school yesterday.' }],
  };
  const item = {
    utteranceId: '7',
    originalText: 'I go to school yesterday.',
    correctedText: 'I went to school yesterday.',
  };

  it('model = config.claudeModel, max_tokens 1500, 발화 id·텍스트를 보낸다', async () => {
    sdk.create.mockResolvedValue(textReply('{"corrections":[]}'));
    await generateCorrections(input);
    const p = lastParams();
    expect(p.model).toBe(config.claudeModel);
    expect(p.max_tokens).toBe(1500);
    const sent = JSON.stringify(p);
    expect(sent).toContain('I go to school yesterday.');
    expect(sent).toContain('7');
  });

  it('응답 JSON(코드펜스 포함)을 parseCorrectionsJson으로 파싱한다', async () => {
    sdk.create.mockResolvedValue(
      textReply(
        `\`\`\`json\n${JSON.stringify({ corrections: [item] })}\n\`\`\``,
      ),
    );
    await expect(generateCorrections(input)).resolves.toEqual([item]);
  });

  it('RK-07: 잘못된 JSON 응답 → [] (교정 0건)', async () => {
    sdk.create.mockResolvedValue(textReply('Sorry, no JSON here.'));
    await expect(generateCorrections(input)).resolves.toEqual([]);
  });

  it('AC-10-4: SDK 예외를 그대로 전파한다', async () => {
    const err = new Error('timeout');
    sdk.create.mockRejectedValue(err);
    await expect(generateCorrections(input)).rejects.toBe(err);
  });
});

describe('BE-09 로그 (NFR-07, 원칙 5.2)', () => {
  it('client.ts는 로그를 남기지 않는다 (API 키·발화 텍스트 노출 없음)', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await generatePartnerReply(
        partnerInput([{ speaker: 'LEARNER', text: 'SECRET_UTTERANCE' }]),
      );
      sdk.create.mockRejectedValue(new Error('boom'));
      await expect(
        generateCorrections({
          targetLanguage: 'EN',
          difficultyLevel: 'KINDERGARTEN',
          learnerUtterances: [{ id: '1', text: 'SECRET_UTTERANCE' }],
        }),
      ).rejects.toThrow('boom');
      expect(spy).not.toHaveBeenCalled();
      expect(errSpy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
      errSpy.mockRestore();
    }
  });
});
