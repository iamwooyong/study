import { type FormEvent, useState } from 'react';
import { Link } from 'react-router';
import { ApiError } from '../api';
import { useAuth } from '../auth';
import '../components/form.css';

export function LoginPage() {
  const { login } = useAuth();
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await login(loginId, password); // 성공하면 GuestOnly 가드가 첫 화면으로 보낸다
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '잠시 후 다시 시도해 주세요.',
      );
      setBusy(false);
    }
  }

  return (
    <>
      <h1>로그인</h1>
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
          />
        </div>
        <div className="field">
          <label htmlFor="password">비밀번호</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="bigbtn primary" disabled={busy}>
          {busy ? '로그인 중…' : '로그인'}
        </button>
        <Link className="bigbtn" to="/signup">
          가입하기
        </Link>
      </form>
    </>
  );
}
