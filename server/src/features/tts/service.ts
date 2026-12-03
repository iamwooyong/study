import { config } from '../../config.ts';
import type { TargetLanguage } from '../../domain/enums.ts';
import { AppError } from '../../http/errors.ts';

// Google Cloud TTS Chirp 3 HD. 앱에서 고를 수 있는 목소리만 허용한다(여성 2, 남성 2).
export const TTS_VOICES = ['Aoede', 'Kore', 'Puck', 'Charon'] as const;
export type TtsVoice = (typeof TTS_VOICES)[number];

const LANGUAGE_CODE: Record<TargetLanguage, string> = {
  EN: 'en-US',
  JA: 'ja-JP',
};

const ENDPOINT = 'https://texttospeech.googleapis.com/v1/text:synthesize';

/** 문장을 MP3로 합성해 base64로 돌려준다. 키가 없으면 TTS_UNAVAILABLE, Google 실패는 TTS_FAILED. */
export async function synthesize(input: {
  text: string;
  language: TargetLanguage;
  voice: TtsVoice;
}): Promise<string> {
  const key = config.googleTtsApiKey;
  if (key === null) throw new AppError('TTS_UNAVAILABLE');
  const languageCode = LANGUAGE_CODE[input.language];
  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        input: { text: input.text },
        voice: {
          languageCode,
          name: `${languageCode}-Chirp3-HD-${input.voice}`,
        },
        audioConfig: { audioEncoding: 'MP3' },
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (cause) {
    throw new AppError('TTS_FAILED', { cause });
  }
  if (!res.ok) {
    // 키 값이 섞일 수 있어 응답 본문은 오류에 넣지 않는다
    throw new AppError('TTS_FAILED', {
      cause: new Error(`google tts ${res.status}`),
    });
  }
  const body = (await res.json()) as { audioContent?: unknown };
  if (typeof body.audioContent !== 'string' || body.audioContent === '') {
    throw new AppError('TTS_FAILED');
  }
  return body.audioContent;
}
