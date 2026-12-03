import { ApiError, synthesizeSpeech } from './api';

// 브라우저 음성(인식·합성) 접근은 이 파일에서만 한다. 미지원·거부는 예외 대신 상태 값으로 돌려준다.

export type SpeechLang = 'EN' | 'JA';

const LANG_TAG: Record<SpeechLang, string> = { EN: 'en-US', JA: 'ja-JP' };

// lib.dom에 SpeechRecognition 타입이 없어 쓰는 만큼만 선언한다.
interface RecognitionResultList {
  length: number;
  [index: number]: { isFinal: boolean; 0: { transcript: string } };
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: RecognitionResultList }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | undefined {
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function isSpeechSupported(): boolean {
  return recognitionCtor() !== undefined;
}

export type ListenResult =
  | { status: 'ok'; text: string }
  | { status: 'unsupported' }
  | { status: 'denied' }
  | { status: 'no-speech' }
  | { status: 'error' };

export interface ListenHandle {
  result: Promise<ListenResult>;
  /** 지금까지 들은 말을 확정하고 끝낸다(말하기 멈춤 버튼). 결과는 result로 온다. */
  stop(): void;
  /** 결과를 버리고 끝낸다(화면 이탈 등). result는 'no-speech'로 끝난다. */
  abort(): void;
}

export function listen(opts: {
  lang: SpeechLang;
  onInterim?: (text: string) => void;
}): ListenHandle {
  const Ctor = recognitionCtor();
  if (!Ctor) {
    return {
      result: Promise.resolve({ status: 'unsupported' }),
      stop() {},
      abort() {},
    };
  }
  let rec: Recognition;
  try {
    rec = new Ctor();
  } catch {
    return {
      result: Promise.resolve({ status: 'error' }),
      stop() {},
      abort() {},
    };
  }
  rec.lang = LANG_TAG[opts.lang];
  rec.interimResults = true;
  rec.continuous = false;

  let aborted = false;
  let settle: (r: ListenResult) => void = () => {};
  const result = new Promise<ListenResult>((resolve) => {
    settle = resolve;
    let text = '';
    let failure: ListenResult | undefined;
    rec.onresult = (e) => {
      text = Array.from(
        { length: e.results.length },
        (_, i) => e.results[i]?.[0].transcript ?? '',
      ).join('');
      opts.onInterim?.(text);
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed')
        failure = { status: 'denied' };
      else if (e.error === 'no-speech') failure = { status: 'no-speech' };
      else if (e.error !== 'aborted') failure = { status: 'error' };
    };
    rec.onend = () => {
      const trimmed = text.trim();
      if (aborted) resolve({ status: 'no-speech' });
      else if (failure) resolve(failure);
      else
        resolve(
          trimmed ? { status: 'ok', text: trimmed } : { status: 'no-speech' },
        );
    };
    try {
      rec.start();
    } catch {
      resolve({ status: 'error' });
    }
  });

  return {
    result,
    stop() {
      try {
        rec.stop();
      } catch {}
    },
    abort() {
      aborted = true;
      // Safari는 abort 뒤 onend가 늦거나 오지 않고 마이크를 잡고 있는 경우가 있어 stop도 부르고 결과를 바로 끝낸다
      rec.onresult = null;
      try {
        rec.abort();
      } catch {}
      try {
        rec.stop();
      } catch {}
      settle({ status: 'no-speech' });
    },
  };
}

export type SpeakResult =
  | { status: 'ok' }
  | { status: 'unsupported' }
  | { status: 'error' };

/** Google 고품질 목소리(서버 /api/tts, Chirp 3 HD). 값은 'google:<이름>' */
export const CLOUD_VOICES = [
  { id: 'google:Aoede', label: 'Aoede · 여성' },
  { id: 'google:Kore', label: 'Kore · 여성' },
  { id: 'google:Puck', label: 'Puck · 남성' },
  { id: 'google:Charon', label: 'Charon · 남성' },
] as const;
const CLOUD_PREFIX = 'google:';

// iOS Safari는 페이지가 오디오를 재생한 뒤 다음 음성 인식에 마이크 소리를 넣어 주지 않는다
// (<audio>·Web Audio 모두, 멈춤을 기다려도 같음). 그래서 iOS에서는 기기 음성만 쓴다.
const IS_IOS =
  typeof navigator !== 'undefined' &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.userAgent.includes('Macintosh') &&
      navigator.maxTouchPoints > 1));

/** 이 기기에서 Google 고품질 목소리를 쓸 수 있는지 */
export const CLOUD_SUPPORTED = !IS_IOS;

// 서버에 키가 없으면(503) 이 화면에서는 다시 묻지 않고 기기 음성만 쓴다
let cloudOff = false;

// 고품질 음성은 Web Audio로 재생한다. iOS에서 <audio> 요소로 재생하면 그 뒤 음성 인식에 소리가 들어오지 않았다.
// 컨텍스트는 탭 안에서 한 번 열어 두고(unlockSpeech), 재생하지 않을 때는 멈춰 두어 마이크를 막지 않는다.
let ctx: AudioContext | undefined;
const RELEASE_DELAY_MS = 250;
let endCurrent: (() => void) | undefined;

function audioContext(): AudioContext | undefined {
  if (typeof AudioContext === 'undefined') return undefined;
  ctx ??= new AudioContext();
  return ctx;
}

/** MP3(base64)를 재생하고 끝나면 true, 재생하지 못하면 false (기기 음성으로 대체). */
async function playAudio(base64: string): Promise<boolean> {
  endCurrent?.();
  const c = audioContext();
  if (!c) return false;
  try {
    const bytes = Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));
    const buffer = await c.decodeAudioData(bytes.buffer);
    await c.resume();
    return await new Promise((resolve) => {
      const source = c.createBufferSource();
      source.buffer = buffer;
      source.connect(c.destination);
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        endCurrent = undefined;
        source.onended = null;
        try {
          source.stop();
        } catch {}
        // iOS는 재생 모드가 완전히 풀리기 전에 인식을 시작하면 마이크 소리가 들어오지 않는다.
        // 멈춤이 끝날 때까지 기다리고 잠깐 여유를 둔 뒤 다음 듣기로 넘긴다.
        c.suspend()
          .catch(() => {})
          .finally(() => setTimeout(() => resolve(true), RELEASE_DELAY_MS));
      };
      endCurrent = finish;
      source.onended = finish;
      source.start();
    });
  } catch {
    return false;
  }
}

/** 재생 중인 음성(기기·고품질 모두)을 멈춘다. */
export function stopSpeaking(): void {
  endCurrent?.();
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}

/** iOS Safari는 사용자 탭 안에서 한 번 재생해야 이후 자동 재생을 허용한다. 버튼 클릭 핸들러에서 await 전에 부른다. */
export function unlockSpeech(): void {
  const c = CLOUD_SUPPORTED ? audioContext() : undefined;
  // 탭 안에서 한 번 깨워 두면 이후 재생이 허용된다. 바로 다시 멈춰 마이크를 막지 않는다.
  c?.resume()
    .then(() => (endCurrent ? undefined : c.suspend()))
    .catch(() => {});
  if (
    typeof speechSynthesis === 'undefined' ||
    typeof SpeechSynthesisUtterance === 'undefined'
  )
    return;
  try {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    speechSynthesis.speak(u);
  } catch {}
}

// 기본 속도(1)는 대화로 듣기에 느려서 조금 올린다
const SPEECH_RATE = 1.1;

// macOS·iOS의 효과음(Novelty)·구형 합성(Eloquence) 음성. 로봇처럼 들려 대화 상대로 쓰지 않는다
const ROBOTIC =
  /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Eddy|Flo|Fred|Good News|Grandma|Grandpa|Jester|Junior|Kathy|Organ|Ralph|Reed|Rocko|Sandy|Shelley|Superstar|Trinoids|Whisper|Wobble|Zarvox)\b/;

// 낮을수록 자연스럽다: 프리미엄 > 향상됨 > 온라인(Google 등) > 일반
const quality = (v: SpeechSynthesisVoice) =>
  /Premium|프리미엄/.test(v.name)
    ? 0
    : /Enhanced|향상/.test(v.name)
      ? 1
      : /Google|Natural|Online/.test(v.name)
        ? 2
        : 3;

/** 브라우저가 음성 목록을 (늦게) 채울 때마다 부른다. 정리 함수를 돌려준다. */
export function onVoicesChanged(listener: () => void): () => void {
  if (typeof speechSynthesis === 'undefined') return () => {};
  speechSynthesis.addEventListener('voiceschanged', listener);
  return () => speechSynthesis.removeEventListener('voiceschanged', listener);
}

/**
 * 학습 언어로 말할 수 있는 자연스러운 음성 목록(좋은 순). 로봇·효과음 음성은 뺀다.
 * 처음엔 비어 있을 수 있어 voiceschanged 때 다시 부른다.
 */
export function listVoices(lang: SpeechLang): SpeechSynthesisVoice[] {
  if (typeof speechSynthesis === 'undefined') return [];
  const tag = LANG_TAG[lang];
  return speechSynthesis
    .getVoices()
    .filter((v) => v.lang.startsWith(tag.slice(0, 2)) && !ROBOTIC.test(v.name))
    .sort(
      (a, b) =>
        quality(a) - quality(b) ||
        Number(b.lang === tag) - Number(a.lang === tag) ||
        a.name.localeCompare(b.name),
    );
}

/**
 * 재생이 끝나면 resolve. 목소리를 고르지 않았거나 Google 목소리면 고품질 음성을 먼저 쓰고,
 * 실패하면 기기 음성(목록에 없으면 가장 자연스러운 것)으로 재생한다.
 */
export async function speak(
  text: string,
  lang: SpeechLang,
  voiceURI = '',
): Promise<SpeakResult> {
  const cloud = voiceURI === '' ? CLOUD_VOICES[0].id : voiceURI;
  if (CLOUD_SUPPORTED && !cloudOff && cloud.startsWith(CLOUD_PREFIX)) {
    try {
      const { audio } = await synthesizeSpeech(
        text,
        lang,
        cloud.slice(CLOUD_PREFIX.length),
      );
      if (await playAudio(audio)) return { status: 'ok' };
    } catch (e) {
      if (e instanceof ApiError && e.status === 503) cloudOff = true;
    }
  }
  return speakDevice(text, lang, voiceURI);
}

function speakDevice(
  text: string,
  lang: SpeechLang,
  voiceURI: string,
): Promise<SpeakResult> {
  if (
    typeof speechSynthesis === 'undefined' ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    return Promise.resolve({ status: 'unsupported' });
  }
  return new Promise((resolve) => {
    try {
      // Safari는 cancel 직후 speak가 소리 없이 끝나는 경우가 있어, 재생 중일 때만 취소한다
      if (speechSynthesis.speaking || speechSynthesis.pending)
        speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = LANG_TAG[lang];
      const voices = listVoices(lang);
      const voice = voices.find((v) => v.voiceURI === voiceURI) ?? voices[0];
      if (voice) u.voice = voice;
      u.rate = SPEECH_RATE;
      u.onend = () => resolve({ status: 'ok' });
      // cancel로 끊긴 이전 발화는 'canceled'/'interrupted' 오류로 끝나므로 실패로 보지 않는다.
      u.onerror = (e) =>
        resolve(
          e.error === 'canceled' || e.error === 'interrupted'
            ? { status: 'ok' }
            : { status: 'error' },
        );
      speechSynthesis.speak(u);
    } catch {
      resolve({ status: 'error' });
    }
  });
}
