// 마이크 상태 전이 (와이어프레임 3.3). 순수 함수라 브라우저 없이 테스트한다.
export type TalkPhase =
  | 'idle' // 대기
  | 'listening' // 듣는 중
  | 'waiting' // 응답 기다림
  | 'playing' // 응답 재생 중
  | 'failed' // 응답 실패
  | 'unavailable'; // 음성 미지원·권한 거부 (텍스트 입력으로 대체)

export type TalkState = {
  phase: TalkPhase;
  interim: string;
  /** 한 번 true가 되면 마이크 대신 텍스트 입력을 쓴다 */
  textOnly: boolean;
  /** 마지막 듣기에서 말이 인식되지 않았다 */
  heardNothing: boolean;
};

export type TalkEvent =
  | { type: 'LISTEN_START' }
  | { type: 'INTERIM'; text: string }
  | { type: 'LISTEN_EMPTY' }
  | { type: 'UNAVAILABLE' }
  | { type: 'SEND_START' }
  | { type: 'REPLY_OK' }
  | { type: 'REPLY_FAILED' }
  | { type: 'REPLAY_START' }
  | { type: 'PLAY_END' };

export const initialTalkState = (supported: boolean): TalkState => ({
  phase: supported ? 'idle' : 'unavailable',
  interim: '',
  textOnly: !supported,
  heardNothing: false,
});

const restPhase = (s: TalkState): TalkPhase =>
  s.textOnly ? 'unavailable' : 'idle';

export function talkReducer(s: TalkState, e: TalkEvent): TalkState {
  switch (e.type) {
    case 'LISTEN_START':
      return s.phase === 'idle' || s.phase === 'failed'
        ? { ...s, phase: 'listening', interim: '', heardNothing: false }
        : s;
    case 'INTERIM':
      return s.phase === 'listening' ? { ...s, interim: e.text } : s;
    case 'LISTEN_EMPTY':
      return s.phase === 'listening'
        ? { ...s, phase: 'idle', interim: '', heardNothing: true }
        : s;
    case 'UNAVAILABLE':
      return {
        ...s,
        phase: 'unavailable',
        interim: '',
        textOnly: true,
      };
    case 'SEND_START':
      // 듣는 중(음성) 또는 텍스트 입력(대기·실패·미지원)에서 시작할 수 있다
      return s.phase === 'listening' ||
        s.phase === 'idle' ||
        s.phase === 'failed' ||
        s.phase === 'unavailable'
        ? { ...s, phase: 'waiting', heardNothing: false }
        : s;
    case 'REPLY_OK':
      return s.phase === 'waiting'
        ? { ...s, phase: 'playing', interim: '' }
        : s;
    case 'REPLY_FAILED':
      return s.phase === 'waiting' ? { ...s, phase: 'failed', interim: '' } : s;
    case 'REPLAY_START':
      return s.phase === 'idle' || s.phase === 'unavailable'
        ? { ...s, phase: 'playing' }
        : s;
    case 'PLAY_END':
      return s.phase === 'playing' ? { ...s, phase: restPhase(s) } : s;
  }
}
