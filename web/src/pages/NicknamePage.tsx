import { type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError, updateNickname } from '../api';
import { useAuth } from '../auth';
import { NICKNAME_MAX_LENGTH } from '../domain';
import '../components/form.css';

export function NicknamePage() {
  const { member, refresh } = useAuth();
  const navigate = useNavigate();
  const [nickname, setNickname] = useState(member?.nickname ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const n = nickname.trim().length;
    if (n < 1 || n > NICKNAME_MAX_LENGTH)
      return setError(`닉네임은 1~${NICKNAME_MAX_LENGTH}자로 입력해 주세요.`);
    setBusy(true);
    setError('');
    try {
      await updateNickname(nickname.trim());
      await refresh();
      navigate('/');
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : '잠시 후 다시 시도해 주세요.',
      );
      setBusy(false);
    }
  }

  return (
    <>
      <h1>닉네임 수정</h1>
      <form className="form" onSubmit={onSubmit}>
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
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="bigbtn primary" disabled={busy}>
          {busy ? '저장 중…' : '저장'}
        </button>
        <Link className="bigbtn" to="/">
          취소
        </Link>
      </form>
    </>
  );
}
