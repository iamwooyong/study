import { useEffect, useReducer, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { CurrentSession, Utterance } from '../api';
import { ApiError, endSession, getCurrentSession, sendUtterance } from '../api';
import { ConfirmSheet } from '../components/ConfirmSheet';
import {
  DIFFICULTY_LABELS,
  STAMP_MIN_LEARNER_UTTERANCES as GOAL,
  LANGUAGE_LABELS,
  UTTERANCE_TEXT_MAX_LENGTH,
} from '../domain';
import { isSpeechSupported, listen, speak } from '../speech';
import './TalkPage.css';
import { initialTalkState, talkReducer } from './talkReducer';

type Session = Omit<CurrentSession, 'utterances'>;

export function TalkPage() {
  const navigate = useNavigate();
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
      if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
    };
  }, [navigate]);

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
      await speak(r.partnerUtterance.text, lang);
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

  const startCall = async () => {
    callRef.current = true;
    setInCall(true);
    while (callRef.current) {
      const status = await startListening();
      // 말이 없었으면 계속 듣고, 마이크를 쓸 수 없거나 인식 오류면 통화를 끝낸다(오류 반복 방지)
      if (status !== 'ok' && status !== 'no-speech') break;
    }
    callRef.current = false;
    setInCall(false);
  };

  const hangUp = () => {
    callRef.current = false;
    listenRef.current?.abort();
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  };

  const replay = async (text: string) => {
    dispatch({ type: 'REPLAY_START' });
    await speak(text, lang);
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
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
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

  const requestEnd = () => (count < GOAL ? setConfirming(true) : void finish());

  const busy = phase === 'waiting' || phase === 'playing' || ending;
  const listening = phase === 'listening';
  const showReplyFailed = phase === 'failed';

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
        ) : inCall ? (
          <>
            <p className="talk-call" role="status">
              📞 통화 중 ·{' '}
              {listening
                ? '듣고 있어요. 말해 보세요'
                : phase === 'waiting'
                  ? '생각 중…'
                  : phase === 'playing'
                    ? '말하는 중…'
                    : '연결 중…'}
            </p>
            <button type="button" className="talk-mic on" onClick={hangUp}>
              📵 끊기
            </button>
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
              onClick={() =>
                listening ? listenRef.current?.stop() : void startListening()
              }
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
