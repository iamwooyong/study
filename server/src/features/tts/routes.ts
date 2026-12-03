import { Router } from 'express';
import { isOneOf, TARGET_LANGUAGES } from '../../domain/enums.ts';
import { UTTERANCE_TEXT_MAX_LENGTH } from '../../domain/rules.ts';
import { requireRole } from '../../http/auth.ts';
import { AppError } from '../../http/errors.ts';
import { synthesize, TTS_VOICES } from './service.ts';

export const ttsRouter = Router();

// 대화 상대 응답을 고품질 음성으로 바꾼다. 원본 음성·합성 결과는 저장하지 않는다 (NF-02).
ttsRouter.post('/api/tts', ...requireRole('LEARNER'), async (req, res) => {
  const { text, language, voice } = req.body ?? {};
  if (
    typeof text !== 'string' ||
    text.trim() === '' ||
    [...text].length > UTTERANCE_TEXT_MAX_LENGTH ||
    !isOneOf(TARGET_LANGUAGES, language) ||
    !isOneOf(TTS_VOICES, voice)
  ) {
    throw new AppError('VALIDATION_ERROR');
  }
  res.json({ audio: await synthesize({ text, language, voice }) });
});
