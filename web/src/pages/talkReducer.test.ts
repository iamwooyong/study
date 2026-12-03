import { describe, expect, it } from 'vitest';
import {
  initialTalkState,
  type TalkEvent,
  type TalkPhase,
  type TalkState,
  talkReducer,
} from './talkReducer';

const at = (phase: TalkPhase, textOnly = false): TalkState => ({
  ...initialTalkState(true),
  phase,
  textOnly,
});
const run = (s: TalkState, e: TalkEvent) => talkReducer(s, e);

describe('talkReducer', () => {
  it('초기 상태는 지원 여부로 정해진다', () => {
    expect(initialTalkState(true)).toMatchObject({
      phase: 'idle',
      textOnly: false,
    });
    expect(initialTalkState(false)).toMatchObject({
      phase: 'unavailable',
      textOnly: true,
    });
  });

  it('대기/실패에서 듣기 시작', () => {
    expect(run(at('idle'), { type: 'LISTEN_START' }).phase).toBe('listening');
    expect(run(at('failed'), { type: 'LISTEN_START' }).phase).toBe('listening');
    expect(run(at('waiting'), { type: 'LISTEN_START' }).phase).toBe('waiting');
  });

  it('듣는 중에만 중간 결과를 받는다', () => {
    expect(run(at('listening'), { type: 'INTERIM', text: 'hi' }).interim).toBe(
      'hi',
    );
    expect(run(at('idle'), { type: 'INTERIM', text: 'hi' }).interim).toBe('');
  });

  it('인식 결과가 없으면 대기로 돌아가고 안내 표시', () => {
    const s = run(
      { ...at('listening'), interim: 'x' },
      { type: 'LISTEN_EMPTY' },
    );
    expect(s).toMatchObject({ phase: 'idle', interim: '', heardNothing: true });
    expect(run(at('waiting'), { type: 'LISTEN_EMPTY' }).phase).toBe('waiting');
  });

  it('미지원·거부는 어느 상태에서든 텍스트 전용으로 바꾼다', () => {
    expect(run(at('listening'), { type: 'UNAVAILABLE' })).toMatchObject({
      phase: 'unavailable',
      textOnly: true,
    });
  });

  it('전송 시작: 듣는 중·텍스트 입력 가능 상태에서만', () => {
    for (const p of ['listening', 'idle', 'failed', 'unavailable'] as const)
      expect(run(at(p), { type: 'SEND_START' }).phase).toBe('waiting');
    for (const p of ['waiting', 'playing'] as const)
      expect(run(at(p), { type: 'SEND_START' }).phase).toBe(p);
  });

  it('응답 성공은 재생, 실패는 응답 실패', () => {
    expect(run(at('waiting'), { type: 'REPLY_OK' }).phase).toBe('playing');
    expect(run(at('waiting'), { type: 'REPLY_FAILED' }).phase).toBe('failed');
    expect(run(at('idle'), { type: 'REPLY_OK' }).phase).toBe('idle');
    expect(run(at('idle'), { type: 'REPLY_FAILED' }).phase).toBe('idle');
  });

  it('다시 재생은 대기·미지원에서만', () => {
    expect(run(at('idle'), { type: 'REPLAY_START' }).phase).toBe('playing');
    expect(run(at('unavailable', true), { type: 'REPLAY_START' }).phase).toBe(
      'playing',
    );
    expect(run(at('waiting'), { type: 'REPLAY_START' }).phase).toBe('waiting');
    expect(run(at('listening'), { type: 'REPLAY_START' }).phase).toBe(
      'listening',
    );
  });

  it('재생이 끝나면 대기(텍스트 전용이면 미지원)로 돌아간다', () => {
    expect(run(at('playing'), { type: 'PLAY_END' }).phase).toBe('idle');
    expect(run(at('playing', true), { type: 'PLAY_END' }).phase).toBe(
      'unavailable',
    );
    expect(run(at('idle'), { type: 'PLAY_END' }).phase).toBe('idle');
  });
});
