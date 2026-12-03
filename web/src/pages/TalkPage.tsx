import { useEffect, useReducer, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { CurrentSession, Utterance } from '../api';
import {
  ApiError,
  endSession,
  getCurrentSession,
  greetPartner,
  sendUtterance,
} from '../api';
import {
  DIFFICULTY_LABELS,
  STAMP_MIN_LEARNER_UTTERANCES as GOAL,
  LANGUAGE_LABELS,
  UTTERANCE_TEXT_MAX_LENGTH,
} from '../domain';
import {
  CLOUD_SUPPORTED,
  CLOUD_VOICES,
  isSpeechSupported,
  listen,
  listVoices,
  onVoicesChanged,
  speak,
  stopSpeaking,
  unlockSpeech,
} from '../speech';
import './TalkPage.css';
import { initialTalkState, talkReducer } from './talkReducer';

type Session = Omit<CurrentSession, 'utterances'>;

export function TalkPage() {
  const navigate = useNavigate();
  // 학습 설정에서 막 시작했으면 바로 전화를 건다 (새로고침·재진입은 제외)
  const autoCallRef = useRef(
    (useLocation().state as { autoCall?: boolean } | null)?.autoCall === true,
  );
  const startCallRef = useRef<() => void>(() => {});
  const [session, setSession] = useState<Session | null>(null);
  const [utterances, setUtterances] = useState<Utterance[]>([]);
  const [loadError, setLoadError] = useState('');
  const [state, dispatch] = useReducer(talkReducer, undefined, () =>
    initialTalkState(isSpeechSupported()),
  );
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [ending, setEnding] = useState(false);
  const listenRef = useRef<ReturnType<typeof listen> | null>(null);
  // 통화 중이면 응답 재생이 끝날 때마다 자동으로 다시 듣는다
  const callRef = useRef(false);
  const [inCall, setInCall] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceURI, setVoiceURI] = useState('');
  // 통화 루프가 처음 렌더의 함수를 계속 쓰므로, 통화 중 바꾼 목소리는 ref로 읽는다
  const voiceRef = useRef('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    getCurrentSession()
      .then(({ learningSession: s }) => {
        if (!alive) return;
        if (!s) return navigate('/setup', { replace: true });
        const { utterances: u, ...rest } = s;
        setSession(rest);
        setUtterances(u);
      })
      .catch((e: unknown) => {
        if (alive)
          setLoadError(
            e instanceof ApiError ? e.message : '불러오지 못했어요.',
          );
      });
    return () => {
      alive = false;
      callRef.current = false;
      listenRef.current?.abort();
      stopSpeaking();
    };
  }, [navigate]);

  useEffect(() => {
    if (!session || !autoCallRef.current) return;
    autoCallRef.current = false;
    navigate('/talk', { replace: true }); // 새로고침하면 다시 걸지 않게 상태를 지운다
    startCallRef.current();
  }, [session, navigate]);

  // 목소리 목록은 브라우저가 늦게 채우므로 voiceschanged 때마다 다시 읽는다
  const voiceLang = session?.targetLanguage;
  useEffect(() => {
    if (!voiceLang) return;
    let saved = '';
    try {
      saved = localStorage.getItem(`partnerVoice.${voiceLang}`) ?? '';
    } catch {}
    voiceRef.current = saved;
    setVoiceURI(saved);
    const load = () => setVoices(listVoices(voiceLang));
    load();
    return onVoicesChanged(load);
  }, [voiceLang]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: 말풍선 수·대기 표시가 바뀔 때만 스크롤한다
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [utterances.length, state.phase === 'waiting']);

  if (loadError) return <p role="alert">{loadError}</p>;
  if (!session) return <p role="status">불러오는 중…</p>;

  const lang = session.targetLanguage;
  const count = utterances.filter((u) => u.speaker === 'LEARNER').length;
  const lastPartner = utterances.findLast((u) => u.speaker === 'PARTNER');
  const { phase } = state;

  const send = async (text: string) => {
    dispatch({ type: 'SEND_START' });
    setError('');
    try {
      const r = await sendUtterance(session.id, text);
      setUtterances((u) => [...u, r.learnerUtterance, r.partnerUtterance]);
      dispatch({ type: 'REPLY_OK' });
      await speak(r.partnerUtterance.text, lang, voiceRef.current);
      dispatch({ type: 'PLAY_END' });
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : '응답을 받지 못했어요. 다시 말해 주세요.',
      );
      dispatch({ type: 'REPLY_FAILED' });
      // 응답 실패(502)에서도 LEARNER 발화는 저장되므로 서버 목록으로 맞춘다
      getCurrentSession()
        .then(
          (c) =>
            c.learningSession && setUtterances(c.learningSession.utterances),
        )
        .catch(() => {});
    }
  };

  const startListening = async () => {
    dispatch({ type: 'LISTEN_START' });
    setError('');
    const h = listen({
      lang,
      onInterim: (text) => dispatch({ type: 'INTERIM', text }),
    });
    listenRef.current = h;
    const r = await h.result;
    if (r.status === 'ok') await send(r.text);
    else if (r.status === 'unsupported' || r.status === 'denied')
      dispatch({ type: 'UNAVAILABLE' });
    else dispatch({ type: 'LISTEN_EMPTY' });
    return r.status;
  };

  // 통화를 걸면 대화 상대가 먼저 인사한다. 실패해도 통화는 이어서 듣기부터 시작한다.
  const greet = async () => {
    dispatch({ type: 'SEND_START' });
    setError('');
    try {
      const { partnerUtterance } = await greetPartner(session.id);
      setUtterances((u) => [...u, partnerUtterance]);
      dispatch({ type: 'REPLY_OK' });
      if (callRef.current)
        await speak(partnerUtterance.text, lang, voiceRef.current);
      dispatch({ type: 'PLAY_END' });
    } catch {
      dispatch({ type: 'REPLY_FAILED' });
    }
  };

  const startCall = async () => {
    unlockSpeech();
    callRef.current = true;
    setInCall(true);
    await greet();
    while (callRef.current) {
      const status = await startListening();
      // 말이 없었으면 계속 듣고, 마이크를 쓸 수 없거나 인식 오류면 통화를 끝낸다(오류 반복 방지)
      if (status !== 'ok' && status !== 'no-speech') break;
    }
    callRef.current = false;
    setInCall(false);
  };

  startCallRef.current = () => {
    if (!state.textOnly) void startCall();
  };

  const hangUp = () => {
    callRef.current = false;
    listenRef.current?.abort();
    stopSpeaking();
  };

  const replay = async (text: string) => {
    dispatch({ type: 'REPLAY_START' });
    await speak(text, lang, voiceRef.current);
    dispatch({ type: 'PLAY_END' });
  };

  const submitText = (e: React.FormEvent) => {
    e.preventDefault();
    const t = draft.trim();
    if (!t) return;
    setDraft('');
    void send(t);
  };

  const finish = async () => {
    setConfirming(false);
    setEnding(true);
    listenRef.current?.abort();
    stopSpeaking();
    try {
      let res: Awaited<ReturnType<typeof endSession>>;
      try {
        res = await endSession(session.id);
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 0)) throw e;
        res = await endSession(session.id); // 종료 API는 멱등이라 한 번 더 요청해도 같은 결과
      }
      navigate(`/report/${session.id}`, { state: res });
    } catch (e) {
      setEnding(false);
      setError(e instanceof ApiError ? e.message : '종료하지 못했어요.');
    }
  };

  const chooseVoice = (uri: string) => {
    voiceRef.current = uri;
    setVoiceURI(uri);
    try {
      localStorage.setItem(`partnerVoice.${lang}`, uri);
    } catch {}
    // 통화·재생 중이 아니면 바로 들어 보게 한다
    if (!inCall && (phase === 'idle' || phase === 'unavailable'))
      void replay(
        lang === 'JA' ? 'こんにちは！よろしくね。' : 'Hi! Nice to meet you.',
      );
  };

  const requestEnd = () => (count < GOAL ? setConfirming(true) : void finish());

  const busy = phase === 'waiting' || phase === 'playing' || ending;
  const listening = phase === 'listening';
  const showReplyFailed = phase === 'failed';
  // 예전에 고른 로봇 음성처럼 목록에서 빠진 값은 자동으로 보여 준다
  const selectedVoice =
    voices.some((v) => v.voiceURI === voiceURI) ||
    (CLOUD_SUPPORTED && CLOUD_VOICES.some((v) => v.id === voiceURI))
      ? voiceURI
      : '';
  const voiceOptions = [
    <option key="" value="">
      {CLOUD_SUPPORTED
        ? '자동 (Google 고품질)'
        : '자동 (가장 자연스러운 목소리)'}
    </option>,
    CLOUD_SUPPORTED && (
      <optgroup key="cloud" label="Google 고품질">
        {CLOUD_VOICES.map((v) => (
          <option key={v.id} value={v.id}>
            {v.label}
          </option>
        ))}
      </optgroup>
    ),
    voices.length > 0 && (
      <optgroup key="device" label="이 기기 목소리">
        {voices.map((v) => (
          <option key={v.voiceURI} value={v.voiceURI}>
            {v.name} ({v.lang})
          </option>
        ))}
      </optgroup>
    ),
  ];

  return (
    <div className="talk">
      <aside className="talk-info">
        <p className="talk-meta">
          <span>
            {LANGUAGE_LABELS[lang]} ({lang})
          </span>
          <span>{DIFFICULTY_LABELS[session.difficultyLevel]}</span>
          <span>{session.theme.name}</span>
        </p>
        <p className="talk-progress">
          <span role="img" aria-label={`${Math.min(count, GOAL)} / ${GOAL}`}>
            {Array.from({ length: GOAL }, (_, i) =>
              i < count ? '●' : '○',
            ).join('')}
          </span>{' '}
          {count} / {GOAL}
        </p>
        {
          <label className="talk-voice">
            상대 목소리
            <select
              value={selectedVoice}
              onChange={(e) => chooseVoice(e.target.value)}
            >
              {voiceOptions}
            </select>
          </label>
        }
        <p className="talk-goal">
          {count >= GOAL
            ? '오늘 도장 조건 달성 ✓'
            : `${GOAL - count}개 더 말하면 도장!`}
        </p>
      </aside>

      <section className="talk-log" aria-label="대화" aria-live="polite">
        {utterances.length === 0 && (
          <p className="talk-empty">
            {state.textOnly
              ? '먼저 말해 보세요'
              : '🎤 버튼을 누르고 먼저 말해 보세요'}
          </p>
        )}
        {utterances.map((u) =>
          u.speaker === 'LEARNER' ? (
            <p key={u.id} className="bubble me">
              {u.text}
            </p>
          ) : (
            <div
              key={u.id}
              className={`bubble bot${phase === 'playing' && u === lastPartner ? ' playing' : ''}`}
            >
              <span>🤖 {u.text}</span>
              <button
                type="button"
                disabled={phase !== 'idle' && phase !== 'unavailable'}
                onClick={() => void replay(u.text)}
              >
                🔊 다시
              </button>
            </div>
          ),
        )}
        {phase === 'waiting' && <p className="bubble bot">🤖 …</p>}
        <div ref={bottomRef} className="talk-bottom" />
      </section>

      <div className="talk-controls">
        {error && (
          <p className="talk-error" role="alert">
            {error}
          </p>
        )}
        {listening && (
          <p className="talk-interim">인식 중: "{state.interim}"</p>
        )}
        {state.heardNothing && phase === 'idle' && !inCall && (
          <p className="hint">말이 들리지 않았어요. 다시 말해 주세요.</p>
        )}
        {state.textOnly ? (
          <>
            <p className="hint">
              이 브라우저에서는 음성을 쓸 수 없어요. PC 또는 Android의
              Chrome에서 열어 주세요. 지금은 글로 입력할 수 있어요.
            </p>
            <form className="talk-text" onSubmit={submitText}>
              <input
                type="text"
                value={draft}
                maxLength={UTTERANCE_TEXT_MAX_LENGTH}
                disabled={busy}
                aria-label="말할 내용"
                onChange={(e) => setDraft(e.target.value)}
              />
              <button type="submit" disabled={busy || !draft.trim()}>
                보내기
              </button>
            </form>
          </>
        ) : (
          <>
            <button
              type="button"
              className="talk-call-start"
              disabled={phase !== 'idle' && phase !== 'failed'}
              onClick={() => void startCall()}
            >
              📞 전화 걸기
            </button>
            <button
              type="button"
              className={`talk-mic${listening ? ' on' : ''}`}
              disabled={phase === 'waiting' || phase === 'playing' || ending}
              onClick={() => {
                if (listening) return listenRef.current?.stop();
                unlockSpeech();
                void startListening();
              }}
            >
              {listening
                ? '■ 말하기 멈춤'
                : phase === 'waiting'
                  ? '… 생각 중'
                  : showReplyFailed
                    ? '🎤 다시 말하기'
                    : '🎤 말하기 시작'}
            </button>
          </>
        )}
        <button
          type="button"
          className="talk-end"
          disabled={busy || listening || inCall}
          onClick={requestEnd}
        >
          학습 종료
        </button>
      </div>

      {inCall && (
        <div className="call" role="dialog" aria-label="통화 중">
          <div className="call-who">
            <span className="call-avatar" aria-hidden="true">
              🤖
            </span>
            <div>
              <p className="call-name">AI 친구</p>
              <p className="call-status" role="status">
                {listening
                  ? '듣고 있어요. 말해 보세요'
                  : phase === 'waiting'
                    ? '생각 중…'
                    : phase === 'playing'
                      ? '말하는 중…'
                      : '연결 중…'}
              </p>
            </div>
          </div>

          {/* 자막: 듣는 중엔 내 말, 그 외엔 상대의 마지막 말 */}
          <p className="call-caption">
            {listening ? state.interim || '…' : (lastPartner?.text ?? '')}
          </p>
          {error && (
            <p className="call-error" role="alert">
              {error}
            </p>
          )}

          <div className="call-keys">
            <div className="call-key">
              <span className="call-round">
                {Math.min(count, GOAL)}/{GOAL}
              </span>
              <span>{count >= GOAL ? '도장 달성' : '도장까지'}</span>
            </div>
            <div className="call-key">
              <span className="call-round" aria-hidden="true">
                🌐
              </span>
              <span>{LANGUAGE_LABELS[lang]}</span>
            </div>
            {
              <label className="call-key">
                <span className="call-round" aria-hidden="true">
                  🗣️
                </span>
                <span>목소리</span>
                <select
                  className="call-select"
                  aria-label="상대 목소리"
                  value={selectedVoice}
                  onChange={(e) => chooseVoice(e.target.value)}
                >
                  {voiceOptions}
                </select>
              </label>
            }
          </div>

          <div className="call-key call-end">
            <button
              type="button"
              className="call-hangup"
              aria-label="끊기"
              onClick={hangUp}
            >
              <svg
                viewBox="0 0 24 24"
                width="32"
                height="32"
                aria-hidden="true"
              >
                <path
                  fill="#fff"
                  d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08c-.18-.17-.29-.42-.29-.7 0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28-.79-.74-1.69-1.36-2.67-1.85-.33-.16-.56-.5-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z"
                />
              </svg>
            </button>
            <span>끊기</span>
          </div>
        </div>
      )}
      {confirming && (
        <ConfirmSheet
          missing={GOAL - count}
          onContinue={() => setConfirming(false)}
          onEnd={() => void finish()}
        />
      )}
      {ending && (
        <div className="talk-ending" role="status" aria-busy="true">
          리포트를 만들고 있어요…
        </div>
      )}
    </div>
  );
}

// 종료 확인 시트(와이어프레임 4). 이 화면에서만 쓰므로 페이지 파일 안에 둔다(원칙 6.2).
type ConfirmSheetProps = {
  missing: number;
  onContinue: () => void;
  onEnd: () => void;
};

function ConfirmSheet({ missing, onContinue, onEnd }: ConfirmSheetProps) {
  const continueRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    continueRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onContinue();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onContinue]);

  return (
    <div className="sheet-backdrop">
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
      >
        <h2 id="sheet-title">학습을 끝낼까요?</h2>
        <p>도장을 받으려면 {missing}개 더 말해야 해요.</p>
        <div className="sheet-actions">
          <button
            ref={continueRef}
            type="button"
            className="sheet-btn sheet-primary"
            onClick={onContinue}
          >
            계속 말하기
          </button>
          <button type="button" className="sheet-btn" onClick={onEnd}>
            그래도 종료
          </button>
        </div>
      </div>
    </div>
  );
}
