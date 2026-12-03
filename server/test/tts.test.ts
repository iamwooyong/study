import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../src/http/errors.ts';
import { api, createLoggedIn, useTestApp } from './helpers.ts';

vi.mock('../src/features/tts/service.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/features/tts/service.ts')>()),
  synthesize: vi.fn(),
}));
const { synthesize } = await import('../src/features/tts/service.ts');

useTestApp();

beforeEach(() => {
  vi.mocked(synthesize).mockReset().mockResolvedValue('QUJD');
});

const valid = { text: 'Hello there!', language: 'EN', voice: 'Aoede' };

describe('POST /api/tts (FE-13 고품질 음성)', () => {
  it('학습자는 합성된 음성을 base64로 받는다', async () => {
    const { cookie } = await createLoggedIn();
    const res = await api('POST', '/api/tts', { cookie, body: valid });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ audio: 'QUJD' });
    expect(synthesize).toHaveBeenCalledWith(valid);
  });

  it.each([
    ['빈 문장', { ...valid, text: '  ' }],
    ['500자 초과', { ...valid, text: 'a'.repeat(501) }],
    ['지원하지 않는 언어', { ...valid, language: 'KO' }],
    ['허용 목록에 없는 목소리', { ...valid, voice: 'Zarvox' }],
  ])('%s는 400', async (_name, body) => {
    const { cookie } = await createLoggedIn();
    const res = await api('POST', '/api/tts', { cookie, body });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(synthesize).not.toHaveBeenCalled();
  });

  it('로그인하지 않으면 401', async () => {
    const res = await api('POST', '/api/tts', { body: valid });
    expect(res.status).toBe(401);
  });

  it('관리자는 403', async () => {
    const { cookie } = await createLoggedIn({ role: 'ADMIN' });
    const res = await api('POST', '/api/tts', { cookie, body: valid });
    expect(res.status).toBe(403);
  });

  it('키가 없으면 503, Google 실패는 502로 앱이 기기 음성으로 대체할 수 있게 한다', async () => {
    const { cookie } = await createLoggedIn();
    vi.mocked(synthesize).mockRejectedValueOnce(
      new AppError('TTS_UNAVAILABLE'),
    );
    expect(
      (await api('POST', '/api/tts', { cookie, body: valid })).status,
    ).toBe(503);
    vi.mocked(synthesize).mockRejectedValueOnce(new AppError('TTS_FAILED'));
    expect(
      (await api('POST', '/api/tts', { cookie, body: valid })).status,
    ).toBe(502);
  });
});
