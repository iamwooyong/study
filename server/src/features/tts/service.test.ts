import { afterEach, describe, expect, it, vi } from 'vitest';
import { config } from '../../config.ts';
import { synthesize } from './service.ts';

const input = { text: 'こんにちは', language: 'JA', voice: 'Kore' } as const;

afterEach(() => {
  vi.restoreAllMocks();
  config.googleTtsApiKey = null;
});

describe('synthesize (Google Cloud TTS)', () => {
  it('키가 없으면 Google을 부르지 않고 TTS_UNAVAILABLE', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    await expect(synthesize(input)).rejects.toMatchObject({
      code: 'TTS_UNAVAILABLE',
    });
    expect(spy).not.toHaveBeenCalled();
  });

  it('언어·목소리를 Chirp 3 HD 이름으로 바꿔 요청하고 audioContent를 돌려준다', async () => {
    config.googleTtsApiKey = 'test-google-key';
    const spy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(Response.json({ audioContent: 'QUJD' }));
    await expect(synthesize(input)).resolves.toBe('QUJD');
    const [url, init] = spy.mock.calls[0] ?? [];
    expect(url).toBe('https://texttospeech.googleapis.com/v1/text:synthesize');
    const headers = init?.headers as Record<string, string>;
    expect(headers['x-goog-api-key']).toBe('test-google-key');
    expect(JSON.parse(String(init?.body))).toEqual({
      input: { text: 'こんにちは' },
      voice: { languageCode: 'ja-JP', name: 'ja-JP-Chirp3-HD-Kore' },
      audioConfig: { audioEncoding: 'MP3' },
    });
  });

  it('Google이 오류를 주거나 연결이 끊기면 TTS_FAILED', async () => {
    config.googleTtsApiKey = 'test-google-key';
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('{}', { status: 403 }),
    );
    await expect(synthesize(input)).rejects.toMatchObject({
      code: 'TTS_FAILED',
    });
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('network'));
    await expect(synthesize(input)).rejects.toMatchObject({
      code: 'TTS_FAILED',
    });
  });
});
