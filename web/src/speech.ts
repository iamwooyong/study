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

/** iOS Safari는 사용자 탭 안에서 한 번 재생해야 이후 자동 재생을 허용한다. 버튼 클릭 핸들러에서 await 전에 부른다. */
export function unlockSpeech(): void {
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

/** 학습 언어로 말할 수 있는 브라우저 음성 목록. 처음엔 비어 있을 수 있어 voiceschanged 때 다시 부른다. */
export function listVoices(lang: SpeechLang): SpeechSynthesisVoice[] {
  if (typeof speechSynthesis === 'undefined') return [];
  const prefix = LANG_TAG[lang].slice(0, 2);
  return speechSynthesis.getVoices().filter((v) => v.lang.startsWith(prefix));
}

/** 재생이 끝나면 resolve. 진행 중인 발화는 취소하고 새로 재생한다. voiceURI가 없거나 못 찾으면 기본 음성. */
export function speak(
  text: string,
  lang: SpeechLang,
  voiceURI?: string,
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
      const voice = voiceURI
        ? speechSynthesis.getVoices().find((v) => v.voiceURI === voiceURI)
        : undefined;
      if (voice) u.voice = voice;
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
