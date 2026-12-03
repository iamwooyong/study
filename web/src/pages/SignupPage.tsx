import { type FormEvent, useState } from 'react';
import { Link } from 'react-router';
import { ApiError, signup } from '../api';
import {
  LOGIN_ID_PATTERN,
  NICKNAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../domain';
import '../components/form.css';

export function SignupPage() {
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  // 편의용 화면 검증이며 최종 검증은 서버가 한다.
  function validate(): string {
    if (!LOGIN_ID_PATTERN.test(loginId))
      return '아이디는 영문 소문자·숫자 4~20자로 입력해 주세요.';
    if (
      password.length < PASSWORD_MIN_LENGTH ||
      password.length > PASSWORD_MAX_LENGTH
    )
      return `비밀번호는 ${PASSWORD_MIN_LENGTH}~${PASSWORD_MAX_LENGTH}자로 입력해 주세요.`;
    const n = nickname.trim().length;
    if (n < 1 || n > NICKNAME_MAX_LENGTH)
      return `닉네임은 1~${NICKNAME_MAX_LENGTH}자로 입력해 주세요.`;
    return '';
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy || !agreed) return;
    const v = validate();
    if (v) return setError(v);
    setBusy(true);
    setError('');
    try {
      await signup({
        loginId,
        password,
        nickname: nickname.trim(),
        isConsentAgreed: true,
      });
      setDone(true);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '잠시 후 다시 시도해 주세요.',
      );
      setBusy(false);
    }
  }

  if (done)
    return (
      <>
        <h1>가입 신청 완료</h1>
        <p role="status">관리자 승인 후 로그인할 수 있어요.</p>
        <Link className="bigbtn" to="/login">
          로그인 화면으로
        </Link>
      </>
    );

  return (
    <>
      <h1>가입</h1>
      <form className="form" onSubmit={onSubmit}>
        <div className="field">
          <label htmlFor="loginId">아이디</label>
          <input
            id="loginId"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            required
            value={loginId}
            onChange={(e) => setLoginId(e.target.value)}
            aria-describedby="loginIdHint"
          />
          <p className="hint" id="loginIdHint">
            영문 소문자·숫자 4~20자
          </p>
        </div>
        <div className="field">
          <label htmlFor="password">비밀번호</label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby="pwHint"
          />
          <p className="hint" id="pwHint">
            {PASSWORD_MIN_LENGTH}~{PASSWORD_MAX_LENGTH}자
          </p>
        </div>
        <div className="field">
          <label htmlFor="nickname">닉네임</label>
          <input
            id="nickname"
            type="text"
            required
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            aria-describedby="nickHint"
          />
          <p className="hint" id="nickHint">
            1~{NICKNAME_MAX_LENGTH}자
          </p>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
          />
          보호자 동의 또는 본인이 성인임
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          className="bigbtn primary"
          disabled={busy || !agreed}
        >
          {busy ? '가입 중…' : '가입 신청'}
        </button>
        <Link className="bigbtn" to="/login">
          이미 계정이 있어요
        </Link>
      </form>
    </>
  );
}
